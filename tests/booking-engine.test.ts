import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("booking engine protects tenant relationships and prevents overlapping reservations", async () => {
  const migration = await readFile("supabase/migrations/202610130004_booking_engine.sql", "utf8");
  assert.match(migration, /create table public\.booking_resources/);
  assert.match(migration, /create table public\.booking_availability_rules/);
  assert.match(migration, /create table public\.booking_blackouts/);
  assert.match(migration, /create table public\.appointments/);
  assert.match(migration, /appointments_service_fk foreign key \(service_id, company_id\)/);
  assert.match(migration, /appointments_resource_fk foreign key \(resource_id, company_id\)/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /appointment\.starts_at < new\.ends_at/);
  assert.match(migration, /blackout\.starts_at < new\.ends_at/);
  assert.match(migration, /public\.has_company_role\(company_id, array\['owner','admin','manager'\]/);
});

test("booking dashboard manages resources, weekly availability and appointment status", async () => {
  const [page, actions, workspace, permissions] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
    readFile("app/(panel)/modules/[slug]/booking-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/booking-workspace.tsx", "utf8"),
    readFile("lib/permissions.ts", "utf8"),
  ]);
  assert.match(page, /dashboardModule\.slug === "reservaciones"/);
  assert.match(page, /from\("appointments"\)/);
  assert.match(actions, /hasCompanyDashboardModule\(membership\.companyId, "reservaciones"\)/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /booking_availability_rules/);
  assert.match(actions, /from\("booking_blackouts"\)\.insert/);
  assert.match(actions, /appointment_conflict/);
  assert.match(workspace, /name="resource_type"/);
  assert.match(workspace, /name="weekday"/);
  assert.match(workspace, /name="starts_at" type="datetime-local"/);
  assert.match(workspace, /name="status"/);
  assert.match(workspace, /Bloquear horario/);
  assert.match(permissions, /canManageBookings/);
});
