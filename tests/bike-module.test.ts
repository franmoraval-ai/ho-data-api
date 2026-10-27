import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Bike schema is tenant-aware and isolated by company",async()=>{
 const sql=await readFile("supabase/migrations/202610260001_ho_data_bike.sql","utf8");
 for(const t of ["bike_customers","bike_bicycles","bike_work_orders","bike_reminders","bike_reminder_settings"]){
  assert.match(sql,new RegExp(`create table public\\.${t}`));
  assert.match(sql,new RegExp(`alter table public\\.${t} enable row level security`));
 }
 assert.match(sql,/foreign key \(customer_id, company_id\)/);
 assert.match(sql,/foreign key \(bicycle_id, company_id\)/);
 assert.match(sql,/foreign key \(work_order_id, bicycle_id, company_id\)/);
 assert.match(sql,/public\.has_company_role\(company_id/);
 assert.match(sql,/create or replace function public\.claim_bike_reminders/);
 assert.match(sql,/for update of r skip locked/);
 assert.match(sql,/c\.reminders_opt_in/);
 assert.match(sql,/where r\.status = 'pending'/);
});
test("Bike template is discoverable with the expected catalog assignments",async()=>{
 const [sql,page]=await Promise.all([
  readFile("supabase/migrations/202610260001_ho_data_bike.sql","utf8"),
  readFile("app/(panel)/clients/new/page.tsx","utf8"),
 ]);
 assert.match(sql,/'Taller de bicicletas', 'taller-bicicletas', 'Ciclismo'/);
 assert.match(sql,/values \('HO Data Bike', 'ho-data-bike'/);
 for(const product of ["whatsapp-comercial","automatizacion-reservaciones","catalogo-servicios","ho-data-bike"]){
  assert.match(sql,new RegExp(`'${product}'`));
 }
 for(const moduleSlug of ["bike","reservaciones","servicios","conversaciones"]){
  assert.match(sql,new RegExp(`'${moduleSlug}'`));
 }
 assert.match(sql,/asistente de un taller pequeño de bicicletas/);
 assert.match(page,/from\("industry_templates"\).*\.eq\("active", true\)/);
 assert.match(page,/from\("industry_template_products"\)/);
 assert.match(page,/from\("industry_template_modules"\)/);
});
test("Bike panel validates role and module on writes",async()=>{
 const [route,actions,page]=await Promise.all([
  readFile("app/api/cron/bike-reminders/route.ts","utf8"),
  readFile("app/(panel)/modules/[slug]/bike-actions.ts","utf8"),
  readFile("app/(panel)/modules/[slug]/page.tsx","utf8"),
 ]);
 assert.match(actions,/hasCompanyDashboardModule\(member\.companyId, "bike"\)/);
 assert.match(actions,/\.eq\("company_id", member\.companyId\)/);
 assert.match(actions,/reminders_consented_at/);
 assert.match(page,/dashboardModule\.slug === "bike"/);
 assert.match(route,/hasValidSinpeCronAuthorization/);
 assert.match(route,/getMetaIntegrationAccessToken/);
 assert.match(route,/type:"template"/);
 assert.doesNotMatch(route,/WHATSAPP_ACCESS_TOKEN/);
});
