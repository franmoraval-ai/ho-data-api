import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("product status changes are authorized, constrained, and audited", async () => {
  const [action, migration] = await Promise.all([
    readFile("app/(panel)/products/actions.ts", "utf8"),
    readFile("supabase/migrations/202609300018_product_status_management.sql", "utf8"),
  ]);

  assert.match(action, /canManageClientPortfolio\(membership\.role, membership\.isInternal\)/);
  assert.match(action, /activeValue !== "true" && activeValue !== "false"/);
  assert.match(action, /\.rpc\("update_product_status"/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /set active = target_active/);
  assert.match(migration, /'product\.status_updated'/);
  assert.match(migration, /'previous_active', previous_active/);
  assert.doesNotMatch(action, /\.from\("products"\)\.update/);
});

test("product cards expose status controls only to authorized managers", async () => {
  const [page, control] = await Promise.all([
    readFile("app/(panel)/products/page.tsx", "utf8"),
    readFile("app/(panel)/products/product-status-control.tsx", "utf8"),
  ]);

  assert.match(page, /canManageProducts \? <ProductStatusControl/);
  assert.match(control, /useActionState\(updateProductStatus/);
  assert.match(control, /disabled=\{pending\}/);
  assert.match(control, /aria-live="polite"/);
});

test("product status audit events have dedicated readable labels", async () => {
  const [page, history] = await Promise.all([
    readFile("app/(panel)/settings/audit/page.tsx", "utf8"),
    readFile("app/(panel)/settings/audit/audit-history.tsx", "utf8"),
  ]);

  assert.match(page, /"product\.status_updated": "Estado de producto actualizado"/);
  assert.match(page, /event\.details\.previous_active \? "Activo" : "Inactivo"/);
  assert.match(history, /product: "Productos"/);
});