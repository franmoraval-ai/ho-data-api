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

test("existing Auth users are located beyond the first directory page", async () => {
  const actions = await readFile("app/(panel)/settings/users/actions.ts", "utf8");
  assert.match(actions, /while \(!userId\)/);
  assert.match(actions, /listUsers\(\{ page, perPage: 1000 \}\)/);
  assert.match(actions, /usersPage\.nextPage === null/);
  assert.match(actions, /page = usersPage\.nextPage/);
  assert.match(actions, /createdUser \? "Invitación enviada y acceso configurado\." : "Acceso configurado para el usuario existente\."/);
});