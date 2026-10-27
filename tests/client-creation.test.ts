import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("client creation is internal-only, audited, and creates an active customer", async () => {
  const [migration, configurationMigration, action, clientsPage, form] = await Promise.all([
    readFile("supabase/migrations/202609300011_client_creation.sql", "utf8"),
    readFile("supabase/migrations/202609300012_client_onboarding_configuration.sql", "utf8"),
    readFile("app/(panel)/clients/actions.ts", "utf8"),
    readFile("app/(panel)/clients/page.tsx", "utf8"),
    readFile("app/(panel)/clients/new/new-client-form.tsx", "utf8"),
  ]);

  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /'customer'/);
  assert.match(migration, /'company\.created'/);
  assert.match(migration, /public\.record_audit_event/);
  assert.match(migration, /grant execute[\s\S]*to authenticated/);
  assert.match(action, /canManageClients\(membership\)/);
  assert.match(action, /rpc\("create_client_company_from_template"/);
  assert.match(configurationMigration, /valid_product_count <> cardinality/);
  assert.match(configurationMigration, /valid_module_count <> cardinality/);
  assert.ok(
    configurationMigration.indexOf("public.create_client_company(") < configurationMigration.indexOf("select count(*)"),
    "authorization must happen before catalog validation"
  );
  assert.match(configurationMigration, /insert into public\.company_products/);
  assert.match(configurationMigration, /insert into public\.company_dashboard_modules/);
  assert.match(configurationMigration, /array_position\(target_module_ids, dashboard_module\.id\) - 1/);
  assert.match(form, /name="product_id"[\s\S]{0,300}type="checkbox"/);
  assert.match(form, /name="module_id"[\s\S]{0,300}type="checkbox"/);
  assert.match(action, /redirect\(`\/clients\/\$\{result\.data\}/);
  assert.match(clientsPage, /href="\/clients\/new"/);
});

test("client creation can invite and assign the initial owner safely", async () => {
  const [migration, action, form, detail, invitation] = await Promise.all([
    readFile("supabase/migrations/202610260002_initial_company_owner.sql", "utf8"),
    readFile("app/(panel)/clients/actions.ts", "utf8"),
    readFile("app/(panel)/clients/new/new-client-form.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
    readFile("lib/access-invitation.ts", "utf8"),
  ]);

  assert.match(migration, /create or replace function public\.assign_initial_company_owner/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /company_already_has_members/);
  assert.match(migration, /user_already_assigned/);
  assert.match(migration, /values \(target_company_id, target_user_id, 'owner', true\)/);
  assert.match(migration, /'company\.initial_owner_assigned'/);
  assert.match(form, /name="invite_owner"/);
  assert.match(action, /generateAccessInvitation/);
  assert.match(action, /rpc\("assign_initial_company_owner"/);
  assert.match(action, /sendAccessEmail/);
  assert.match(action, /\?access=invited/);
  assert.match(detail, /access === "invited"/);
  assert.match(invitation, /type: "invite"/);
  assert.match(invitation, /type: "recovery"/);
  assert.match(invitation, /api\.brevo\.com\/v3\/smtp\/email/);
});
