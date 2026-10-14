import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("service catalog is tenant scoped and reusable by every launch template", async () => {
  const migration = await readFile("supabase/migrations/202610130008_service_catalog.sql", "utf8");
  assert.match(migration, /create table public\.business_locations/);
  assert.match(migration, /create table public\.service_categories/);
  assert.match(migration, /create table public\.business_services/);
  assert.match(migration, /create table public\.business_service_locations/);
  assert.match(migration, /public\.is_active_company_member\(company_id\)/);
  assert.match(migration, /public\.has_company_role\(company_id, array\['owner','admin','manager'\]/);
  assert.match(migration, /business_service_locations_service_fk/);
  assert.match(migration, /business_service_locations_location_fk/);
  assert.match(migration, /template\.slug in \('lavacar-detailing','floristeria-regalos','salon-belleza','consultorio-salud','veterinaria-grooming','taller-mecanico'\)/);
});

test("service catalog UI supports categories, branches, pricing and booking availability", async () => {
  const [page, actions, workspace, permissions] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
    readFile("app/(panel)/modules/[slug]/service-catalog-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/service-catalog-workspace.tsx", "utf8"),
    readFile("lib/permissions.ts", "utf8"),
  ]);
  assert.match(page, /dashboardModule\.slug === "servicios"/);
  assert.match(page, /from\("business_services"\)/);
  assert.match(actions, /hasCompanyDashboardModule\(membership\.companyId, "servicios"\)/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(workspace, /name="price"/);
  assert.match(workspace, /name="duration_minutes"/);
  assert.match(workspace, /name="booking_enabled"/);
  assert.match(workspace, /name="location_id"/);
  assert.match(permissions, /canManageServiceCatalog/);
});
