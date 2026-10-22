import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  createWebhookEventKey,
  hasValidCronAuthorization,
} from "../lib/webhook/inbox.ts";
import { splitWhatsAppWebhookEvents } from "../lib/webhook/events.ts";

test("webhook event keys prefer the WhatsApp message id", () => {
  assert.equal(
    createWebhookEventKey('{"event":1}', "message-123"),
    "whatsapp:message-123"
  );
});

test("webhook event keys hash payloads without a message id", () => {
  const first = createWebhookEventKey('{"event":1}');
  const second = createWebhookEventKey('{"event":1}');

  assert.match(first, /^payload:[a-f0-9]{64}$/);
  assert.equal(first, second);
});

test("cron authorization requires the configured bearer secret", () => {
  const previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "cron-test-secret";

  try {
    assert.equal(
      hasValidCronAuthorization("Bearer cron-test-secret"),
      true
    );
    assert.equal(hasValidCronAuthorization("Bearer wrong"), false);
    assert.equal(hasValidCronAuthorization(null), false);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = previousSecret;
    }
  }
});

test("webhook inbox migration enforces durable retry contracts", async () => {
  const sql = (
    await Promise.all([
      readFile(
        "supabase/migrations/202609290001_webhook_event_inbox.sql",
        "utf8"
      ),
      readFile(
        "supabase/migrations/202609290002_webhook_reply_checkpoint.sql",
        "utf8"
      ),
      readFile(
        "supabase/migrations/202609300007_webhook_partition_ordering.sql",
        "utf8"
      ),
    ])
  ).join("\n");

  assert.match(sql, /event_key text not null unique/);
  assert.match(sql, /for update skip locked/);
  assert.match(sql, /attempts < 8/);
  assert.match(sql, /status = 'processing'/);
  assert.match(sql, /reply_message_id text/);
  assert.match(sql, /mark_webhook_reply_sent/);
  assert.match(sql, /partition_key text not null/);
  assert.match(sql, /sequence_id bigint generated always as identity/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /active\.partition_key = event\.partition_key/);
  assert.match(sql, /earlier\.sequence_id < event\.sequence_id/);
  assert.match(sql, /earlier\.status in \('pending', 'failed', 'processing'\)/);
  assert.match(sql, /grant execute[\s\S]*to service_role/);
  assert.doesNotMatch(sql, /grant execute[\s\S]*to authenticated/);
});

test("webhook retries resume duplicate incoming messages", async () => {
  const route = await readFile("app/api/webhook/route.ts", "utf8");

  assert.match(route, /event\.attempts > 1/);
  assert.match(
    route,
    /duplicateRows\.length > 0 &&\s+!context\.isRetry/
  );
  assert.match(route, /context\.replyMessageId/);
  assert.match(route, /markWebhookReplySent/);
});

test("sales replies keep the configured assistant business scope", async () => {
  const route = await readFile("app/api/webhook/route.ts", "utf8");

  assert.match(route, /fuente principal y autoritativa sobre el negocio/);
  assert.match(route, /claramente fuera del alcance del negocio/);
  assert.match(route, /no prometas orientación, gestión ni seguimiento humano/i);
  assert.doesNotMatch(route, /asesor comercial de HO Data/);
  assert.doesNotMatch(route, /compatible con HO Data/);
});

test("Siempre al Día answers an initial price question before the intake form", async () => {
  const route = await readFile("app/api/webhook/route.ts", "utf8");

  assert.match(route, /function detectPricingQuestion/);
  assert.match(route, /isSiempreAlDiaPricingQuestion/);
  assert.match(route, /El servicio cuesta ₡35\.000/);
  assert.match(route, /número para realizarlo se le indicará al final del proceso/);
});

test("delivery statuses are stored without entering the commercial flow", async () => {
  const [route, monitoringMigration, clientMigration, backfillMigration, operationsPage] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile(
      "supabase/migrations/202609300001_whatsapp_delivery_monitoring.sql",
      "utf8"
    ),
    readFile(
      "supabase/migrations/202609300002_ho_seguridad_client_classification.sql",
      "utf8"
    ),
    readFile(
      "supabase/migrations/202609300004_fix_delivery_event_backfill.sql",
      "utf8"
    ),
    readFile("app/(panel)/webhooks/page.tsx", "utf8"),
  ]);

  assert.match(route, /value\?\.statuses \?\? \[\]/);
  assert.match(route, /rpc\/record_whatsapp_delivery_status/);
  assert.match(route, /whatsappNumbers\[0\]\.mode === "notifications"/);
  assert.match(monitoringMigration, /create table public\.whatsapp_delivery_events/);
  assert.match(monitoringMigration, /on conflict \(whatsapp_message_id\) do update/);
  assert.match(monitoringMigration, /excluded\.status_at > public\.whatsapp_delivery_events\.status_at/);
  assert.match(monitoringMigration, /'1277605688775376'/);
  assert.match(monitoringMigration, /'notifications'/);
  assert.doesNotMatch(monitoringMigration, /recipient_id/);
  assert.match(clientMigration, /is_internal = false/);
  assert.match(clientMigration, /where slug = 'ho-seguridad'/);
  assert.match(backfillMigration, /jsonb_array_elements/);
  assert.match(backfillMigration, /\{value,metadata,phone_number_id\}/);
  assert.match(backfillMigration, /record_whatsapp_delivery_status/);
  assert.doesNotMatch(backfillMigration, /recipient_id/);
  assert.match(operationsPage, /from\("whatsapp_delivery_events"\)/);
  assert.match(operationsPage, /Operación de bots/);
  assert.match(operationsPage, /whatsapp_number_id/);
  assert.doesNotMatch(operationsPage, /recipient_id/);
});

test("webhook operations can isolate failures without widening retry eligibility", async () => {
  const [table, page, actions, sidebar, liveRefresh, retryButton, metricsMigration] = await Promise.all([
    readFile("app/(panel)/webhooks/webhook-event-table.tsx", "utf8"),
    readFile("app/(panel)/webhooks/page.tsx", "utf8"),
    readFile("app/(panel)/webhooks/actions.ts", "utf8"),
    readFile("components/app-sidebar.tsx", "utf8"),
    readFile("app/(panel)/webhooks/operations-live-refresh.tsx", "utf8"),
    readFile("app/(panel)/webhooks/retry-number-button.tsx", "utf8"),
    readFile("supabase/migrations/202610220001_bot_operational_metrics.sql", "utf8"),
  ]);

  assert.match(table, /normalize\("NFD"\)/);
  assert.match(table, /event\.event_key/);
  assert.match(table, /event\.last_error/);
  assert.match(table, /\["failed", "dead"\]\.includes\(event\.status\)/);
  assert.match(table, /\["pending", "processing"\]\.includes\(event\.status\)/);
  assert.match(table, /form action=\{retryWebhookEvent\}/);
  assert.match(table, /setStatusFilter\("all"\)/);
  assert.match(page, /<WebhookEventTable/);
  assert.match(page, /eq\("company_id", selectedCompanyId\)/);
  assert.match(page, /get_conversation_attention/);
  assert.match(page, /Formulario incompleto/);
  assert.match(actions, /eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /event\.partition_key\.split\(":"\)\[1\]/);
  assert.match(sidebar, /Operación de bots/);
  assert.match(liveRefresh, /15_000/);
  assert.match(liveRefresh, /document\.visibilityState/);
  assert.match(retryButton, /retryFailedWebhookEventsForNumber/);
  assert.match(actions, /like\("partition_key", `%:\$\{number\.phone_number_id\}:%`\)/);
  assert.match(actions, /webhook\.number_failures_retried/);
  assert.match(page, /get_bot_operational_metrics/);
  assert.match(page, /Rendimiento del bot/);
  assert.match(metricsMigration, /message\.company_id = target_company_id/);
  assert.match(metricsMigration, /conversation\.whatsapp_number_id = target_whatsapp_number_id/);
  assert.match(metricsMigration, /has_company_role/);
  assert.match(metricsMigration, /interval '7 days'/);
});

test("batched Meta payloads preserve every message and delivery status", () => {
  const events = splitWhatsAppWebhookEvents({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "waba-1",
        changes: [{
          field: "messages",
          value: {
            metadata: { phone_number_id: "phone-1" },
            contacts: [{ profile: { name: "Ana" } }],
            messages: [
              { id: "message-1", from: "50611111111", type: "text" },
              { id: "message-2", from: "50611111111", type: "text" },
            ],
            statuses: [
              { id: "outbound-1", status: "sent", timestamp: "1" },
              { id: "outbound-2", status: "read", timestamp: "2" },
            ],
          },
        }],
      },
      {
        id: "waba-2",
        changes: [{
          field: "messages",
          value: {
            metadata: { phone_number_id: "phone-2" },
            messages: [{ id: "message-3", from: "50622222222", type: "text" }],
          },
        }],
      },
    ],
  });

  assert.equal(events.length, 5);
  assert.deepEqual(events.map((event) => event.messageId).filter(Boolean), [
    "message-1",
    "message-2",
    "message-3",
  ]);
  assert.equal(events.filter((event) => event.partitionKey.startsWith("status:")).length, 2);
});

test("automated replies use tenant tokens with a recruitment-only legacy fallback", async () => {
  const [route, integrationToken] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile("lib/meta/integration-token.ts", "utf8"),
  ]);

  assert.match(route, /select=id,company_id,recruitment_company_id,assistant_id,mode,waba_id/);
  assert.match(route, /getMetaIntegrationAccessToken/);
  assert.match(
    route,
    /integrationToken \?\?[\s\S]*recruitmentCompanyId[\s\S]*process\.env\.WHATSAPP_ACCESS_TOKEN/
  );
  assert.match(integrationToken, /whatsapp_business_integrations/);
  assert.match(integrationToken, /company_id=eq/);
  assert.match(integrationToken, /waba_id=eq/);
  assert.match(integrationToken, /decryptMetaAccessToken/);
});

test("inactive or unconfigured assistants never send automatic replies", async () => {
  const route = await readFile("app/api/webhook/route.ts", "utf8");

  assert.match(route, /if \(!assistant\)/);
  assert.match(route, /assistant_inactive: true/);
  assert.match(route, /reply_sent: false/);
  assert.match(route, /Respuesta automática omitida: asistente inactivo o no configurado/);
});

test("failed automatic replies throw so the durable webhook inbox retries them", async () => {
  const sender = await readFile("lib/webhook/send-text-reply.ts", "utf8");
  assert.match(sender, /throw new Error\("WhatsApp access token unavailable/);
  assert.match(sender, /throw new Error\(`Automated WhatsApp reply failed with status/);
  assert.match(sender, /throw new Error\("Automated WhatsApp reply did not return a message id/);
  assert.match(sender, /throw new Error\(`Outbound WhatsApp message save failed with status/);
});


test("message echoes from the WhatsApp Business app keep outbound context", () => {
  const events = splitWhatsAppWebhookEvents({
    object: "whatsapp_business_account",
    entry: [{
      changes: [{
        field: "smb_message_echoes",
        value: {
          metadata: { phone_number_id: "business-number-1" },
          message_echoes: [{
            from: "business-phone",
            to: "customer-phone",
            id: "echo-1",
            timestamp: "1739321024",
            type: "text",
            text: { body: "Respuesta enviada desde WhatsApp" },
          }],
        },
      }],
    }],
  });

  assert.equal(events.length, 1);
  assert.equal(events[0]?.messageId, "echo-1");
  assert.equal(events[0]?.partitionKey, "contact:business-number-1:customer-phone");
  const value = (events[0]?.payload.entry as Array<{ changes: Array<{ value: { message_echoes: unknown[] } }> }>)[0]
    ?.changes[0]?.value;
  assert.equal(value?.message_echoes.length, 1);
});

test("webhook stores WhatsApp Business app echoes as outbound and pauses automation", async () => {
  const route = await readFile("app/api/webhook/route.ts", "utf8");

  assert.match(route, /message_echoes\?: WhatsAppMessageEcho\[\]/);
  assert.match(route, /processWhatsAppMessageEcho/);
  assert.match(route, /direction: "outbound"/);
  assert.match(route, /message_text: extractMessageText\(echo\)/);
  assert.match(route, /automation_paused: true/);
  assert.match(route, /message_echo: true/);
});
