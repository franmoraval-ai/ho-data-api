import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("HO Seguridad receives a tenant-scoped delivery module", async () => {
  const [migration, modulePage] = await Promise.all([
    readFile(
      "supabase/migrations/202609300005_ho_seguridad_delivery_module.sql",
      "utf8"
    ),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
  ]);

  assert.match(migration, /'entregas-whatsapp'/);
  assert.match(migration, /'\/modules\/whatsapp-deliveries'/);
  assert.match(migration, /company\.slug = 'ho-seguridad'/);
  assert.match(modulePage, /dashboardModule\.slug === "entregas-whatsapp"/);
  assert.match(modulePage, /from\("whatsapp_delivery_events"\)/);
  assert.match(modulePage, /\.eq\("company_id", companyId\)/);
  assert.doesNotMatch(modulePage, /recipient_id/);
});