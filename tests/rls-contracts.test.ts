import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrations = [
  "supabase/migrations/202609250001_panel_read_policies.sql",
  "supabase/migrations/202609280003_lead_update_policy.sql",
  "supabase/migrations/202609280005_hr_foundation.sql",
  "supabase/migrations/202609280006_company_member_management.sql",
];

test("tenant policies bind access to company membership", async () => {
  const sql = (await Promise.all(migrations.map((file) => readFile(file, "utf8")))).join("\n");
  assert.match(sql, /membership\.company_id = target_company_id/);
  assert.match(sql, /membership\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /membership\.active = true/);
  assert.match(sql, /is_active_company_member\(company_id\)/);
});

test("write policies require explicit role checks", async () => {
  const sql = (await Promise.all(migrations.map((file) => readFile(file, "utf8")))).join("\n");
  assert.match(sql, /has_company_role\([\s\S]*company_id/);
  assert.match(sql, /commercial roles update company leads/);
  assert.match(sql, /hr managers update company evaluations/);
});

test("member administration preserves tenant and owner invariants", async () => {
  const sql = await readFile("supabase/migrations/202609280006_company_member_management.sql", "utf8");
  assert.match(sql, /membership\.company_id = target_company_id/);
  assert.match(sql, /membership\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /membership\.active = true/);
  assert.match(sql, /membership\.role::text in \('owner', 'admin'\)/);
  assert.match(sql, /raise exception 'owner_required'/);
  assert.match(sql, /raise exception 'last_owner_required'/);
  assert.match(sql, /on conflict \(company_id, user_id\)/);
});