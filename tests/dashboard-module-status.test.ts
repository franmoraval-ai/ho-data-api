import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("internal managers can change global dashboard module availability safely", async () => {
  const [action, migration] = await Promise.all([
    readFile("app/(panel)/settings/modules/actions.ts", "utf8"),
    readFile("supabase/migrations/202609300015_dashboard_module_status.sql", "utf8"),
  ]);
  assert.match(action, /canManageClientPortfolio\(membership\.role, membership\.isInternal\)/);
  assert.match(action, /activeValue !== "true" && activeValue !== "false"/);
  assert.match(action, /rpc\("update_dashboard_module_status"/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /for update/);
  assert.match(migration, /set active = target_active/);
  assert.match(migration, /'dashboard_module\.status_updated'/);
});

test("module catalog exposes assignment impact and an accessible status control", async () => {
  const [page, control, settings] = await Promise.all([
    readFile("app/(panel)/settings/modules/page.tsx", "utf8"),
    readFile("app/(panel)/settings/modules/module-status-control.tsx", "utf8"),
    readFile("app/(panel)/settings/page.tsx", "utf8"),
  ]);
  assert.match(page, /company_dashboard_modules/);
  assert.match(page, /assignmentCounts\.get\(module\.id\)/);
  assert.match(control, /useActionState\(updateDashboardModuleStatus/);
  assert.match(control, /aria-live="polite"/);
  assert.match(settings, /href="\/settings\/modules"/);
});

test("retired modules disable company access without hiding assignment history", async () => {
  const [migration, page, configurator] = await Promise.all([
    readFile("supabase/migrations/202609300017_module_deactivation_cleanup.sql", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/dashboard-configurator.tsx", "utf8"),
  ]);

  assert.match(migration, /dashboard_module\.active = false[\s\S]*assignment\.enabled = true/);
  assert.match(migration, /if target_active = false then[\s\S]*set enabled = false/);
  assert.match(migration, /get diagnostics disabled_assignment_count = row_count/);
  assert.match(migration, /'disabled_assignments', disabled_assignment_count/);
  assert.match(page, /select\("id, name, slug, description, icon, active"\)/);
  assert.match(page, /if \(!module\.active && !assignment\) return \[\]/);
  assert.match(configurator, /module\.catalogActive \? null : <span className="catalog-retired">Retirado<\/span>/);
  assert.match(configurator, /disabled=\{!module\.catalogActive\}/);
});