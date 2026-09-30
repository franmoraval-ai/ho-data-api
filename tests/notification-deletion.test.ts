import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("notification deletion is permanent, tenant-aware, and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290010_notification_deletion.sql",
    "utf8"
  );

  assert.match(sql, /public\.has_company_role\([\s\S]*notification_company_id/);
  assert.match(sql, /array\['owner', 'admin'\]::text\[\]/);
  assert.match(sql, /delete from public\.notifications/);
  assert.match(sql, /'notification\.deleted'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /notification\.destination|notification\.message/);
});

test("notification deletion requires explicit confirmation", async () => {
  const button = await readFile(
    "app/(panel)/notifications/delete-notification-button.tsx",
    "utf8"
  );

  assert.match(button, /window\.confirm/);
  assert.match(button, /eliminará definitivamente/);
  assert.match(button, /deleteNotification/);
});