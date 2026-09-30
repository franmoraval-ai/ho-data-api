import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("HO Seguridad receives a tenant-scoped delivery module", async () => {
  const [migration, dashboardMigration, modulePage] = await Promise.all([
    readFile(
      "supabase/migrations/202609300005_ho_seguridad_delivery_module.sql",
      "utf8"
    ),
    readFile(
      "supabase/migrations/202609300009_whatsapp_delivery_dashboard.sql",
      "utf8"
    ),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
  ]);

  assert.match(migration, /'entregas-whatsapp'/);
  assert.match(migration, /'\/modules\/whatsapp-deliveries'/);
  assert.match(migration, /company\.slug = 'ho-seguridad'/);
  assert.match(modulePage, /dashboardModule\.slug === "entregas-whatsapp"/);
  assert.match(modulePage, /rpc\("get_whatsapp_delivery_dashboard"/);
  assert.doesNotMatch(modulePage, /from\("whatsapp_delivery_events"\)/);
  assert.doesNotMatch(modulePage, /from\("whatsapp_operational_notifications"\)/);
  assert.match(dashboardMigration, /is_active_company_member\(target_company_id\)/);
  assert.match(dashboardMigration, /recipient_phone_masked/);
  assert.match(modulePage, /Detalle no registrado/);
  assert.doesNotMatch(modulePage, /recipient_id/);
});

test("operational notification details remain tenant scoped and link in either arrival order", async () => {
  const migration = await readFile(
    "supabase/migrations/202609300006_operational_notification_details.sql",
    "utf8"
  );

  assert.match(migration, /create table public\.whatsapp_operational_notifications/);
  assert.match(migration, /public\.is_active_company_member\(company_id\)/);
  assert.match(migration, /public\.is_internal_operator\(\)/);
  assert.match(migration, /whatsapp_number\.mode = 'notifications'/);
  assert.match(migration, /on conflict \(whatsapp_message_id\) do update/);
  assert.match(migration, /after insert or update of whatsapp_message_id/);
  assert.match(migration, /delivery\.company_id = target_company_id/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
});