import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  getOperationalNotificationCredentialHash,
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

test("operational notification credentials use deterministic hashes", () => {
  const first = getOperationalNotificationCredentialHash("Bearer integration-secret");
  const second = getOperationalNotificationCredentialHash("Bearer integration-secret");

  assert.equal(first, second);
  assert.match(first ?? "", /^[a-f0-9]{64}$/);
  assert.equal(getOperationalNotificationCredentialHash(null), null);
});

test("operational notification ingestion derives tenancy from its credential", async () => {
  const route = await readFile("app/api/operational-notifications/route.ts", "utf8");

  assert.match(route, /resolve_operational_notification_phone_id/);
  assert.match(route, /target_key_hash: credentialHash/);
  assert.match(route, /rpc\("record_operational_notification"/);
  assert.doesNotMatch(route, /payload\.company_id/);
  assert.doesNotMatch(route, /target_company_id:/);
});

test("notification integration credentials are hashed and bound to one number", async () => {
  const migration = await readFile(
    "supabase/migrations/202609300008_whatsapp_number_integrations.sql",
    "utf8"
  );

  assert.match(migration, /key_hash text not null unique/);
  assert.match(migration, /whatsapp_number_id uuid not null unique/);
  assert.match(migration, /whatsapp_number\.company_id = integration\.company_id/);
  assert.match(migration, /whatsapp_number\.mode = 'notifications'/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
});

test("delivery dashboard joins once, counts all statuses, and masks recipient phones", async () => {
  const [migration, modulePage] = await Promise.all([
    readFile("supabase/migrations/202609300009_whatsapp_delivery_dashboard.sql", "utf8"),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
  ]);

  assert.match(migration, /full join public\.whatsapp_delivery_events/);
  assert.match(migration, /group by delivery\.status/);
  assert.match(migration, /recipient_phone_masked/);
  assert.match(migration, /right\(regexp_replace\(notification\.recipient_phone/);
  assert.match(migration, /is_active_company_member\(target_company_id\)/);
  assert.match(modulePage, /rpc\("get_whatsapp_delivery_dashboard"/);
  assert.doesNotMatch(modulePage, /\.from\("whatsapp_operational_notifications"\)/);
  assert.doesNotMatch(modulePage, /record\.detail\?\.recipient_phone/);
});