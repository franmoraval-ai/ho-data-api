import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Meta legal pages identify the controller and explain WhatsApp data handling", async () => {
  const [privacy, terms, deletionRoute, deauthorizeRoute, migration] = await Promise.all([
    readFile("app/privacy/page.tsx", "utf8"),
    readFile("app/terms/page.tsx", "utf8"),
    readFile("app/api/meta/data-deletion/route.ts", "utf8"),
    readFile("app/api/meta/deauthorize/route.ts", "utf8"),
    readFile("supabase/migrations/202609300012_meta_data_deletion.sql", "utf8"),
  ]);

  assert.match(privacy, /Los Halcones del Oriente Seguridad Internacional/);
  assert.match(privacy, /3-101-633301/);
  assert.match(privacy, /francisco@hoseguridad\.com/);
  assert.match(privacy, /WhatsApp Business/);
  assert.match(privacy, /tokens de integración se almacenan cifrados/);
  assert.match(privacy, /href="\/data-deletion"/);
  assert.match(terms, /políticas de Meta y WhatsApp/);
  assert.match(terms, /href="\/privacy"/);
  assert.match(deletionRoute, /verifyMetaSignedRequest/);
  assert.match(deletionRoute, /confirmation_code/);
  assert.match(deauthorizeRoute, /revoke_meta_user_integrations/);
  assert.match(migration, /delete from public\.whatsapp_business_integrations/);
  assert.match(migration, /grant execute[\s\S]*to service_role/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
});