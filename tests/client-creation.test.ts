import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("client creation is internal-only, audited, and creates an active customer", async () => {
  const [migration, action, clientsPage] = await Promise.all([
    readFile("supabase/migrations/202609300011_client_creation.sql", "utf8"),
    readFile("app/(panel)/clients/actions.ts", "utf8"),
    readFile("app/(panel)/clients/page.tsx", "utf8"),
  ]);

  assert.match(migration, /membership\.role::text in \('owner', 'admin', 'manager'\)/);
  assert.match(migration, /company\.is_internal = true/);
  assert.match(migration, /'customer'/);
  assert.match(migration, /'company\.created'/);
  assert.match(migration, /public\.record_audit_event/);
  assert.match(migration, /grant execute[\s\S]*to authenticated/);
  assert.match(action, /canManageClients\(membership\)/);
  assert.match(action, /rpc\("create_client_company"/);
  assert.match(action, /redirect\(`\/clients\/\$\{result\.data\}`\)/);
  assert.match(clientsPage, /href="\/clients\/new"/);
});