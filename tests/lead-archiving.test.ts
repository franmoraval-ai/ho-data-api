import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("lead archiving is reversible, tenant-aware, and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290006_lead_archiving.sql",
    "utf8"
  );

  assert.match(sql, /add column archived_at timestamptz/);
  assert.match(sql, /create or replace function public\.set_lead_archived/);
  assert.match(sql, /public\.has_company_role\([\s\S]*lead_company_id/);
  assert.match(sql, /'lead\.archived'/);
  assert.match(sql, /'lead\.restored'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.leads/);
});

test("active commercial views exclude archived opportunities", async () => {
  const [prospects, leads, analytics] = await Promise.all([
    readFile("app/(panel)/prospects/page.tsx", "utf8"),
    readFile("app/(panel)/leads/page.tsx", "utf8"),
    readFile("app/(panel)/analytics/page.tsx", "utf8"),
  ]);

  assert.match(prospects, /\.is\("archived_at", null\)/);
  assert.match(leads, /leadsQuery\.is\("archived_at", null\)/);
  assert.match(leads, /leadsQuery\.not\("archived_at", "is", null\)/);
  assert.equal(analytics.match(/\.is\("archived_at", null\)/g)?.length, 2);
});