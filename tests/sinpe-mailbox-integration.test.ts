import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  decryptSinpeCredential,
  encryptSinpeCredential,
} from "../lib/sinpe/credential-crypto.ts";

test("SINPE mailbox credentials use authenticated encryption", () => {
  const key = randomBytes(32).toString("base64");
  const encrypted = encryptSinpeCredential("app-password", key);

  assert.notEqual(encrypted.ciphertext, "app-password");
  assert.equal(decryptSinpeCredential(encrypted, key), "app-password");
  assert.throws(() => decryptSinpeCredential(encrypted, randomBytes(32).toString("base64")));
});

test("SINPE mailbox integrations are tenant-bound and hide credentials", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050002_sinpe_mailbox_integrations.sql",
    "utf8"
  );

  assert.match(migration, /foreign key \(account_id, company_id\)/);
  assert.match(migration, /references public\.sinpe_payment_accounts\(id, company_id\)/);
  assert.match(migration, /has_company_role\(company_id/);
  assert.match(migration, /grant select \([\s\S]*email_address[\s\S]*\) on public\.sinpe_mailbox_integrations to authenticated/);
  assert.doesNotMatch(migration, /grant select \([\s\S]*password_ciphertext[\s\S]*\) on public\.sinpe_mailbox_integrations to authenticated/);
  assert.match(migration, /grant all on public\.sinpe_mailbox_integrations to service_role/);
});

test("review events can be safely reprocessed without changing completed duplicates", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050003_sinpe_review_reprocessing.sql",
    "utf8"
  );

  assert.match(migration, /existing_match_status <> 'review'/);
  assert.match(migration, /or target_processing_error is not null/);
  assert.match(migration, /was_duplicate := true/);
  assert.match(migration, /where id = existing_event_id and company_id = target_company_id/);
});