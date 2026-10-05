import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("permanent contact deletion removes every structured personal record", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290011_contact_permanent_deletion.sql",
    "utf8"
  );

  assert.match(sql, /array\['owner', 'admin'\]::text\[\]/);
  assert.match(sql, /contact_archived_at is null/);
  assert.match(sql, /delete from public\.notifications/);
  assert.match(sql, /delete from public\.messages/);
  assert.match(sql, /delete from public\.leads/);
  assert.match(sql, /delete from public\.conversations/);
  assert.match(sql, /delete from public\.webhook_events/);
  assert.match(sql, /delete from public\.contacts/);
  assert.match(sql, /'contact\.deleted'/);
  assert.doesNotMatch(sql, /contact_phone_number[,)]\s*$/m);
});

test("permanent deletion is only exposed for archived contacts with confirmation", async () => {
  const [page, directory, button] = await Promise.all([
    readFile("app/(panel)/contacts/page.tsx", "utf8"),
    readFile("app/(panel)/contacts/contact-directory.tsx", "utf8"),
    readFile("app/(panel)/contacts/delete-contact-button.tsx", "utf8"),
  ]);

  assert.match(page, /canDelete=\{canManageUsers\(membership\.role\)\}/);
  assert.match(directory, /archived && canDelete \? <DeleteContactButton/);
  assert.match(button, /window\.confirm/);
  assert.match(button, /no se puede deshacer/);
  assert.match(button, /deleteContactPermanently/);
});