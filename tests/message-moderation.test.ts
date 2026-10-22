import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("conversation messages can be voided or hidden with an audit trail", async () => {
  const [migration, page, actions, controls] = await Promise.all([
    readFile("supabase/migrations/202610220003_message_moderation.sql", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/actions.ts", "utf8"),
    readFile("app/(panel)/conversations/message-moderation-actions.tsx", "utf8"),
  ]);
  assert.match(migration, /moderation_status text not null default 'active'/);
  assert.match(migration, /message\.moderation_status = 'active'/);
  assert.match(page, /neq\("moderation_status", "deleted"\)/);
  assert.match(page, /Mensaje anulado/);
  assert.match(actions, /message\.voided/);
  assert.match(actions, /message\.deleted_from_view/);
  assert.match(actions, /operation === "void" && message\.direction !== "outbound"/);
  assert.match(controls, /¿Anular este mensaje\?/);
  assert.match(controls, /¿Borrar este mensaje del panel\?/);
});
