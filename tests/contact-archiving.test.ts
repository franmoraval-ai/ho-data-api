import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("contact archiving is reversible, tenant-aware, and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290007_contact_archiving.sql",
    "utf8"
  );

  assert.match(sql, /add column archived_at timestamptz/);
  assert.match(sql, /create or replace function public\.set_contact_archived/);
  assert.match(sql, /public\.has_company_role\([\s\S]*contact_company_id/);
  assert.match(sql, /'contact\.archived'/);
  assert.match(sql, /'contact\.restored'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.contacts/);
});

test("the active directory hides archived contacts and incoming messages restore them", async () => {
  const [contactsPage, webhook] = await Promise.all([
    readFile("app/(panel)/contacts/page.tsx", "utf8"),
    readFile("app/api/webhook/route.ts", "utf8"),
  ]);

  assert.match(contactsPage, /contactsQuery\.is\("archived_at", null\)/);
  assert.match(contactsPage, /contactsQuery\.not\("archived_at", "is", null\)/);
  assert.match(webhook, /archived_at: null/);
  assert.match(webhook, /archived_by: null/);
});