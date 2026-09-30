import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  hasValidOperationalNotificationAuthorization,
  parseOperationalNotification,
} from "../lib/operational-notifications.ts";

test("operational notification authorization requires the exact bearer key", () => {
  assert.equal(
    hasValidOperationalNotificationAuthorization("Bearer integration-secret", "integration-secret"),
    true
  );
  assert.equal(
    hasValidOperationalNotificationAuthorization("Bearer wrong", "integration-secret"),
    false
  );
  assert.equal(hasValidOperationalNotificationAuthorization(null, "integration-secret"), false);
});

test("operational notification payloads are normalized and bounded", () => {
  const result = parseOperationalNotification({
    whatsapp_message_id: " wamid.123 ",
    message_text: " Alerta en acceso norte ",
    supervisor_name: " Ana ",
    recipient_name: " Central ",
    recipient_phone: "+50680000000",
    site: "Puesto norte",
    category: "Incidencia",
    priority: "high",
    sent_at: "2026-09-30T20:14:00Z",
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.whatsapp_message_id, "wamid.123");
    assert.equal(result.value.message_text, "Alerta en acceso norte");
    assert.equal(result.value.supervisor_name, "Ana");
    assert.equal(result.value.priority, "high");
    assert.equal(result.value.sent_at, "2026-09-30T20:14:00.000Z");
  }

  assert.equal(
    parseOperationalNotification({
      whatsapp_message_id: "wamid.123",
      message_text: "x".repeat(4001),
      sent_at: "2026-09-30T20:14:00Z",
    }).ok,
    false
  );
});

test("operational notification ingestion derives tenancy from server configuration", async () => {
  const route = await readFile("app/api/operational-notifications/route.ts", "utf8");

  assert.match(route, /OPERATIONAL_NOTIFICATIONS_API_KEY/);
  assert.match(route, /OPERATIONAL_NOTIFICATIONS_PHONE_NUMBER_ID/);
  assert.match(route, /rpc\("record_operational_notification"/);
  assert.doesNotMatch(route, /payload\.company_id/);
  assert.doesNotMatch(route, /target_company_id:/);
});