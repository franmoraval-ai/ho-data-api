import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationPath =
  "supabase/migrations/202609290003_administrative_audit_log.sql";

test("audit events expose read-only history to user managers", async () => {
  const sql = await readFile(migrationPath, "utf8");

  assert.match(sql, /alter table public\.audit_events enable row level security/);
  assert.match(sql, /audit_events_select_managers/);
  assert.match(sql, /array\['owner', 'admin'\]::text\[\]/);
  assert.match(sql, /grant select on table public\.audit_events to authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete).*audit_events.*authenticated/);
});

test("audit event writer cannot be called by application roles", async () => {
  const sql = await readFile(migrationPath, "utf8");

  assert.match(
    sql,
    /revoke all on function public\.record_audit_event[\s\S]*from public, anon, authenticated/
  );
  assert.doesNotMatch(
    sql,
    /grant execute on function public\.record_audit_event[\s\S]*to authenticated/
  );
});

test("company member mutations write before and after audit snapshots", async () => {
  const sql = await readFile(migrationPath, "utf8");
  const auditWrites = sql.match(/perform public\.record_audit_event/g) ?? [];

  assert.equal(auditWrites.length, 2);
  assert.match(sql, /company_member\.upserted/);
  assert.match(sql, /company_member\.access_updated/);
  assert.match(sql, /'before', jsonb_build_object/);
  assert.match(sql, /'after', jsonb_build_object/);
  assert.doesNotMatch(sql, /resource_email|ip_address/);
});

test("member access audit avoids PostgreSQL current_role collisions", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290005_fix_member_audit_role.sql",
    "utf8"
  );

  assert.match(sql, /previous_member_role text/);
  assert.match(sql, /previous_member_active boolean/);
  assert.match(sql, /if previous_member_role = 'owner'/);
  assert.match(sql, /'role', previous_member_role/);
  assert.doesNotMatch(sql, /\bcurrent_role\b/);
});

test("audit history is searchable from server-summarized non-sensitive rows", async () => {
  const [page, history] = await Promise.all([
    readFile("app/(panel)/settings/audit/page.tsx", "utf8"),
    readFile("app/(panel)/settings/audit/audit-history.tsx", "utf8"),
  ]);

  assert.match(page, /"company\.profile_updated": "Ficha de cliente actualizada"/);
  assert.match(page, /"whatsapp_integration\.key_rotated": "Credencial de integración rotada"/);
  assert.match(page, /satisfies AuditHistoryItem/);
  assert.match(page, /<AuditHistory events=\{history\}/);
  assert.match(history, /normalize\("NFD"\)/);
  assert.match(history, /event\.resourceType !== resourceType/);
  assert.match(history, /setResourceType\("all"\)/);
  assert.doesNotMatch(history, /details|previous_lifecycle|resource_id/);
});