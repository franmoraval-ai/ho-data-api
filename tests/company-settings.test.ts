import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("owners and admins can update only their current company name", async () => {
  const [migration, action, page, form] = await Promise.all([
    readFile("supabase/migrations/202610130003_company_name_management.sql", "utf8"),
    readFile("app/(panel)/settings/actions.ts", "utf8"),
    readFile("app/(panel)/settings/page.tsx", "utf8"),
    readFile("app/(panel)/settings/company-name-form.tsx", "utf8"),
  ]);

  assert.match(migration, /create or replace function public\.update_company_name/);
  assert.match(migration, /public\.has_company_role\([\s\S]*array\['owner', 'admin'\]/);
  assert.match(migration, /where id = target_company_id/);
  assert.match(migration, /company\.name_updated/);
  assert.match(migration, /grant execute[\s\S]*to authenticated/);
  assert.match(action, /\["owner", "admin"\]\.includes\(membership\.role\)/);
  assert.match(action, /target_company_id: membership\.companyId/);
  assert.match(action, /revalidatePath\("\/settings"\)/);
  assert.match(page, /canManageAccess \? <CompanyNameForm/);
  assert.match(form, /name="company_name"/);
  assert.match(action, /Nombre actualizado/);
  assert.match(form, /Guardando\.\.\./);
});
