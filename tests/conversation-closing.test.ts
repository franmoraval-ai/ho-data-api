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
  const [page, deleteButton, messageContent] = await Promise.all([
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/delete-conversation-button.tsx", "utf8"),
    readFile("app/(panel)/conversations/message-content.tsx", "utf8"),
  ]);

  assert.match(page, /\.eq\("is_active", !showClosed\)/);
  assert.match(page, /closed=true/);
  assert.match(page, /closeConversation/);
  assert.match(page, /Historial de conversaciones/);
  assert.match(page, /showClosed \? <DeleteConversationButton/);
  assert.match(deleteButton, /window\.confirm/);
  assert.match(page, /<MessageContent id=\{message\.id\}/);
  assert.match(messageContent, /Imagen recibida por WhatsApp/);
  assert.doesNotMatch(page, /message\.message_text \?\? `\[\$\{message\.message_type/);
});

test("closed conversation deletion is tenant scoped and preserves contacts and cases", async () => {
  const actions = await readFile("app/(panel)/conversations/actions.ts", "utf8");
  assert.match(actions, /export async function deleteClosedConversation/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /\.eq\("is_active", false\)/);
  assert.match(actions, /from\("messages"\)[\s\S]*\.delete\(\)/);
  assert.match(actions, /from\("leads"\)[\s\S]*\.delete\(\)/);
  assert.match(actions, /from\("conversations"\)[\s\S]*\.delete\(\)/);
  assert.match(actions, /action: "conversation\.deleted"/);
  assert.doesNotMatch(actions, /from\("contacts"\)\s*\.delete\(\)/);
  assert.doesNotMatch(actions, /from\("case_files"\)\s*\.delete\(\)/);
});

test("conversation inbox is searchable without losing active or closed navigation", async () => {
  const [inbox, page] = await Promise.all([
    readFile("app/(panel)/conversations/conversation-inbox.tsx", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
  ]);

  assert.match(inbox, /normalize\("NFD"\)/);
  assert.match(inbox, /conversation\.contactName/);
  assert.match(inbox, /conversation\.phoneNumber/);
  assert.match(inbox, /conversation\.topic/);
  assert.match(inbox, /params\.set\("closed", "true"\)/);
  assert.match(inbox, /params\.set\("whatsapp", whatsappNumberId\)/);
  assert.match(inbox, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(inbox, /Sin coincidencias/);
  assert.match(page, /<ConversationInbox/);
  assert.match(page, /selectedId=\{selectedConversation\.id\}/);
  assert.match(page, /from\("whatsapp_numbers"\)/);
  assert.match(page, /name="whatsapp"/);
  assert.match(page, /configuredWhatsAppNumberId/);
  assert.doesNotMatch(page, /Todos los números/);
  assert.match(page, /\.eq\("whatsapp_number_id", selectedWhatsAppNumberId\)/);
  assert.match(page, /whatsappNumberId=\{selectedWhatsAppNumberId\}/);
});

test("active conversations identify unanswered and overdue messages", async () => {
  const [migration, inbox, page] = await Promise.all([
    readFile("supabase/migrations/202610020011_conversation_attention_summary.sql", "utf8"),
    readFile("app/(panel)/conversations/conversation-inbox.tsx", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
  ]);

  assert.match(migration, /distinct on \(message\.conversation_id\)/);
  assert.match(migration, /message\.company_id = target_company_id/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /extract\(epoch from \(current_timestamp - message\.created_at\)\)/);
  assert.match(page, /last_direction === "inbound"/);
  assert.match(page, /waitMinutes >= selectedResponseSlaMinutes/);
  assert.match(page, /response_sla_minutes/);
  assert.match(page, /new Date\(second\.activityAt\)\.getTime\(\) - new Date\(first\.activityAt\)\.getTime\(\)/);
  assert.match(inbox, />Nuevas <span>/);
  assert.match(inbox, /Rezagadas/);
  assert.match(inbox, /conversation-attention-badge/);
});

test("manual replies use the tenant credential and persist the Meta message", async () => {
  const [actions, page, composer] = await Promise.all([
    readFile("app/(panel)/conversations/actions.ts", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/conversation-composer.tsx", "utf8"),
  ]);

  assert.match(actions, /export async function sendConversationReply/);
  assert.match(actions, /membership\.companyId, "conversaciones"/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /whatsappNumber\.mode !== "commercial"/);
  assert.match(actions, /decryptMetaAccessToken/);
  assert.match(actions, /graph\.facebook\.com/);
  assert.match(actions, /direction: "outbound"/);
  assert.match(actions, /action: "conversation\.reply_sent"/);
  assert.match(actions, /automation_paused: true/);
  assert.match(actions, /automation_paused_by: membership\.userId/);
  assert.doesNotMatch(actions, /WHATSAPP_ACCESS_TOKEN/);
  assert.match(page, /!showClosed \? <ConversationComposer/);
  assert.match(composer, /useActionState\(sendConversationReply/);
  assert.match(composer, /name="message_text"/);
  assert.match(composer, /maxLength=\{4096\}/);
});

test("human takeover can resume automation within the same company", async () => {
  const [actions, page] = await Promise.all([
    readFile("app/(panel)/conversations/actions.ts", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
  ]);

  assert.match(actions, /export async function resumeConversationAutomation/);
  assert.match(actions, /automation_paused: false/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /action: "conversation\.automation_resumed"/);
  assert.match(page, /selectedConversation\.automation_paused/);
  assert.match(page, /Reanudar bot/);
  assert.match(page, /Bot activo/);
});

test("the conversation workspace refreshes while the tab is visible", async () => {
  const [page, liveRefresh] = await Promise.all([
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/conversation-live-refresh.tsx", "utf8"),
  ]);

  assert.match(page, /<ConversationLiveRefresh \/>/);
  assert.match(liveRefresh, /router\.refresh\(\)/);
  assert.match(liveRefresh, /refreshIntervalMs = 4_000/);
  assert.match(liveRefresh, /document\.visibilityState !== "visible"/);
  assert.match(liveRefresh, /clearInterval/);
});


test("new inbound conversations show WhatsApp-style notification badges", async () => {
  const [layout, sidebar, inbox] = await Promise.all([
    readFile("app/(panel)/layout.tsx", "utf8"),
    readFile("components/app-sidebar.tsx", "utf8"),
    readFile("app/(panel)/conversations/conversation-inbox.tsx", "utf8"),
  ]);

  assert.match(layout, /get_conversation_attention/);
  assert.match(layout, /last_direction === "inbound"/);
  assert.match(layout, /newConversationCount=\{newConversationCount\}/);
  assert.match(sidebar, /nav-notification-badge/);
  assert.match(sidebar, /conversaciones nuevas/);
  assert.match(inbox, />Nuevas <span>/);
  assert.match(inbox, /: "Nuevo"/);
});


test("conversation view defaults to the configured bot number and newest activity first", async () => {
  const [page, layout] = await Promise.all([
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/layout.tsx", "utf8"),
  ]);

  assert.match(page, /\.select\("id, label, phone_number_id, assistant_id, response_sla_minutes"\)/);
  assert.match(page, /find\(\(number\) => number\.assistant_id\)/);
  assert.match(page, /selectedWhatsAppNumberId =/);
  assert.match(page, /new Date\(second\.activityAt\)/);
  assert.match(page, /Cambiar número/);
  assert.match(layout, /not\("assistant_id", "is", null\)/);
  assert.match(layout, /activeConversationQuery\.eq\([\s\S]*?"whatsapp_number_id",[\s\S]*?configuredWhatsAppNumber\.id/);
});
