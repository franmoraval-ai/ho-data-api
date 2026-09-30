import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  createWebhookEventKey,
  hasValidCronAuthorization,
} from "../lib/webhook/inbox.ts";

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
    ])
  ).join("\n");

  assert.match(sql, /event_key text not null unique/);
  assert.match(sql, /for update skip locked/);
  assert.match(sql, /attempts < 8/);
  assert.match(sql, /status = 'processing'/);
  assert.match(sql, /reply_message_id text/);
  assert.match(sql, /mark_webhook_reply_sent/);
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
  assert.match(operationsPage, /Entregas de WhatsApp/);
  assert.doesNotMatch(operationsPage, /recipient_id/);
});