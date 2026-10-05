import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("client product subscriptions support validated lifecycle states and dates", async () => {
  const [action, page, configurator] = await Promise.all([
    readFile("app/(panel)/clients/[id]/actions.ts", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/dashboard-configurator.tsx", "utf8"),
  ]);

  assert.match(action, /\["active", "paused", "cancelled", "expired"\] as const/);
  assert.match(action, /status === "expired" && !endsAt/);
  assert.match(action, /startedAt && endsAt && endsAt < startedAt/);
  assert.match(action, /try \{[\s\S]*const subscriptions =/);
  assert.match(action, /rpc\("save_company_product_subscriptions"/);
  assert.match(page, /status, started_at, ends_at/);
  assert.match(configurator, /<option value="cancelled">Cancelado<\/option>/);
  assert.match(configurator, /name=\{`ends_at_\$\{product\.id\}`\}/);
});

test("subscription updates are authorized, tenant-scoped, and audited", async () => {
  const migration = await readFile("supabase/migrations/202609300013_company_product_subscriptions.sql", "utf8");

  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /where id = target_company_id and is_internal = false/);
  assert.match(migration, /product\.active = false/);
  assert.match(migration, /coalesce\(jsonb_typeof\(target_subscriptions\), 'null'\) <> 'array'/);
  assert.match(migration, /subscription\.status = 'expired' and subscription\.ends_at is null/);
  assert.match(migration, /on conflict \(company_id, product_id\)/);
  assert.match(migration, /'company_products\.configured'/);
  assert.match(migration, /public\.record_audit_event/);
});

test("retired products pause active subscriptions without becoming invisible", async () => {
  const [migration, page, configurator] = await Promise.all([
    readFile("supabase/migrations/202609300016_product_deactivation_cleanup.sql", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/dashboard-configurator.tsx", "utf8"),
  ]);

  assert.match(migration, /if target_active = false then[\s\S]*set status = 'paused'/);
  assert.match(migration, /product\.active = false[\s\S]*assignment\.status = 'active'/);
  assert.match(migration, /get diagnostics paused_subscription_count = row_count/);
  assert.match(migration, /'paused_subscriptions', paused_subscription_count/);
  assert.match(page, /select\("id, name, description, active"\)/);
  assert.match(page, /if \(!product\.active && !assignment\) return \[\]/);
  assert.match(configurator, /product\.catalogActive \? null : <span className="catalog-retired">Retirado<\/span>/);
  assert.match(configurator, /disabled=\{!product\.catalogActive\}/);
});