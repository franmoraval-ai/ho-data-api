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