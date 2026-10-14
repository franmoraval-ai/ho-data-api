import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("industry templates install an editable tenant configuration atomically", async () => {
  const [migration, action, page, form] = await Promise.all([
    readFile("supabase/migrations/202610130002_industry_templates.sql", "utf8"),
    readFile("app/(panel)/clients/actions.ts", "utf8"),
    readFile("app/(panel)/clients/new/page.tsx", "utf8"),
    readFile("app/(panel)/clients/new/new-client-form.tsx", "utf8"),
  ]);

  assert.match(migration, /create table public\.industry_templates/);
  assert.match(migration, /create table public\.company_template_installations/);
  assert.match(migration, /public\.is_internal_operator\(\)/);
  assert.match(migration, /create or replace function public\.create_client_company_from_template/);
  assert.match(migration, /public\.create_client_company_with_configuration/);
  assert.match(migration, /insert into public\.assistants/);
  assert.match(migration, /whatsapp_numbers_assign_default_assistant/);
  assert.match(migration, /new\.mode = 'commercial' and new\.assistant_id is null/);
  assert.match(migration, /'industry_template\.installed'/);
  assert.match(migration, /consultorio-salud/);
  assert.match(migration, /Nunca diagnostiques/);
  assert.match(action, /rpc\("create_client_company_from_template"/);
  assert.match(action, /target_template_id: templateId/);
  assert.match(page, /from\("industry_templates"\)/);
  assert.match(page, /industry_template_products/);
  assert.match(page, /industry_template_modules/);
  assert.match(form, /name="template_id"/);
  assert.match(form, /Plantilla por industria/);
  assert.match(form, /setProductIds\(template\?\.productIds/);
  assert.match(form, /setModuleIds\(template\?\.moduleIds/);
});

test("the initial catalog contains the six reusable launch verticals", async () => {
  const migration = await readFile("supabase/migrations/202610130002_industry_templates.sql", "utf8");
  for (const slug of [
    "lavacar-detailing",
    "floristeria-regalos",
    "salon-belleza",
    "consultorio-salud",
    "veterinaria-grooming",
    "taller-mecanico",
  ]) {
    assert.match(migration, new RegExp(`'${slug}'`));
  }
});
