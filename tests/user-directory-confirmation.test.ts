import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the authorized member directory exposes only email confirmation state", async () => {
  const migration = await readFile("supabase/migrations/202609300014_member_email_confirmation.sql", "utf8");

  assert.match(migration, /email_confirmed boolean/);
  assert.match(migration, /auth_user\.email_confirmed_at is not null as email_confirmed/);
  assert.match(migration, /public\.has_company_role\([\s\S]*array\['owner', 'admin'\]/);
  assert.match(migration, /revoke all[\s\S]*from public, anon/);
  assert.doesNotMatch(migration, /encrypted_password|confirmation_token|recovery_token/);
});

test("user management distinguishes pending invitations from active access", async () => {
  const [page, management] = await Promise.all([
    readFile("app/(panel)/settings/users/page.tsx", "utf8"),
    readFile("app/(panel)/settings/users/user-management.tsx", "utf8"),
  ]);

  assert.match(page, /email_confirmed: boolean/);
  assert.match(management, /member\.email_confirmed \? "Confirmado" : "Invitación pendiente"/);
  assert.match(management, /title=\{member\.email_confirmed \? "Correo confirmado"/);
  assert.match(management, /defaultValue=\{String\(member\.active\)\} name="active"/);
});

test("access emails use Brevo for new and returning Auth users", async () => {
  const [actions, invitation] = await Promise.all([
    readFile("app/(panel)/settings/users/actions.ts", "utf8"),
    readFile("lib/access-invitation.ts", "utf8"),
  ]);

  assert.match(actions, /generateAccessInvitation/);
  assert.match(invitation, /admin\.auth\.admin\.generateLink\(\{/);
  assert.match(invitation, /type: "invite"/);
  assert.match(invitation, /type: "recovery"/);
  assert.match(invitation, /while \(!userId\)/);
  assert.match(invitation, /listUsers\(\{ page, perPage: 1000 \}\)/);
  assert.match(invitation, /usersPage\.nextPage === null/);
  assert.match(invitation, /page = usersPage\.nextPage/);
  assert.match(invitation, /https:\/\/api\.brevo\.com\/v3\/smtp\/email/);
  assert.match(invitation, /BREVO_API_KEY/);
  assert.match(invitation, /actionLink/);
  assert.doesNotMatch(invitation, /resetPasswordForEmail/);
});
test("member removal is tenant-scoped, guarded, audited, and exposed in the UI", async () => {
  const [migration, actions, management] = await Promise.all([
    readFile("supabase/migrations/202610130002_company_member_removal.sql", "utf8"),
    readFile("app/(panel)/settings/users/actions.ts", "utf8"),
    readFile("app/(panel)/settings/users/user-management.tsx", "utf8"),
  ]);

  assert.match(migration, /create or replace function public\.remove_company_member/);
  assert.match(migration, /membership\.role::text in \('owner', 'admin'\)/);
  assert.match(migration, /target_user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /last_owner_required/);
  assert.match(migration, /delete from public\.company_members[\s\S]*company_id = target_company_id[\s\S]*user_id = target_user_id/);
  assert.match(migration, /company_member\.removed/);
  assert.match(migration, /grant execute[\s\S]*to authenticated/);
  assert.doesNotMatch(migration, /delete from auth\.users/);
  assert.match(actions, /supabase\.rpc\("remove_company_member"/);
  assert.match(actions, /userId === membership\.userId/);
  assert.match(management, /window\.confirm/);
  assert.match(management, /title="Eliminar del equipo"/);
});
