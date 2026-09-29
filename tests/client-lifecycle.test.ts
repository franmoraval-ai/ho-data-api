import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("client lifecycle transitions are internal-only and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290009_company_lifecycle_management.sql",
    "utf8"
  );

  assert.match(sql, /public\.is_internal_operator\(\)/);
  assert.match(sql, /target_lifecycle not in \('customer', 'paused', 'churned'\)/);
  assert.match(sql, /company\.is_internal = false/);
  assert.match(sql, /operator_company_id/);
  assert.match(sql, /'company\.lifecycle_updated'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.companies/);
});

test("the client portfolio separates current and finalized companies", async () => {
  const [listPage, detailPage] = await Promise.all([
    readFile("app/(panel)/clients/page.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
  ]);

  assert.match(listPage, /clientsQuery\.eq\("lifecycle", "churned"\)/);
  assert.match(listPage, /clientsQuery\.in\("lifecycle", \["customer", "paused"\]\)/);
  assert.match(detailPage, /setCompanyLifecycle/);
  assert.match(detailPage, /value="churned"/);
});