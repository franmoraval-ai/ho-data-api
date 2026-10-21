import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("WhatsApp booking sessions are service-only and tenant constrained", async () => {
  const migration = await readFile("supabase/migrations/202610130010_booking_whatsapp.sql", "utf8");
  assert.match(migration, /create table public\.booking_whatsapp_sessions/);
  assert.match(migration, /unique \(company_id, conversation_id\)/);
  assert.match(migration, /foreign key \(service_id, company_id\)/);
  assert.match(migration, /foreign key \(resource_id, company_id\)/);
  assert.match(migration, /grant all on public\.booking_whatsapp_sessions to service_role/);
  assert.match(migration, /revoke all on public\.booking_whatsapp_sessions from public, anon, authenticated/);
});

test("webhook routes booking before generic case and AI processing", async () => {
  const [route, service] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile("lib/booking/whatsapp-service.ts", "utf8"),
  ]);
  assert.ok(route.indexOf("handleBookingWhatsAppIntake") < route.indexOf("ensureWhatsAppCase({"));
  assert.match(route, /flow: "booking"/);
  assert.match(service, /slug=eq\.reservaciones/);
  assert.match(service, /booking_enabled=eq\.true/);
  assert.match(service, /input === "menu"/);
  assert.match(service, /isBookingIntent/);
  assert.match(service, /if \(!isBookingIntent\(input\)\) return \{ handled: false/);
  assert.match(service, /input === "cancelar"/);
  assert.match(service, /appointment_conflict/);
  assert.match(service, /status: "confirmed", source: "whatsapp"/);
  assert.match(service, /cancelar cita/);
});
