import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("conversation closing preserves history and records an audit event", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290008_conversation_closing.sql",
    "utf8"
  );

  assert.match(sql, /create or replace function public\.close_conversation/);
  assert.match(sql, /public\.has_company_role\([\s\S]*conversation_company_id/);
  assert.match(sql, /status = 'closed'/);
  assert.match(sql, /is_active = false/);
  assert.match(sql, /'conversation\.closed'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.(conversations|messages)/);
});

test("the conversation workspace separates active and closed history", async () => {
  const page = await readFile("app/(panel)/conversations/page.tsx", "utf8");

  assert.match(page, /\.eq\("is_active", !showClosed\)/);
  assert.match(page, /closed=true/);
  assert.match(page, /closeConversation/);
  assert.match(page, /Historial de conversaciones/);
});