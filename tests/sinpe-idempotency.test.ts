import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { hasValidSinpeCronAuthorization } from "../lib/sinpe/authorization.ts";
import { createSinpeRawHash } from "../lib/sinpe/message.ts";

test("duplicate email content produces the same SHA-256 hash", () => {
  const message = {
    aliasKey: "7f29ca",
    subject: "Confirmación SINPE",
    text: "Monto recibido: CRC 12,500.00\r\n",
  };
  assert.equal(
    createSinpeRawHash(message),
    createSinpeRawHash({ ...message, text: "Monto recibido: CRC 12,500.00\n" })
  );
  assert.match(createSinpeRawHash(message), /^[a-f0-9]{64}$/);
});

test("SINPE cron requires the exact configured bearer secret", () => {
  const previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "sinpe-cron-secret";
  try {
    assert.equal(hasValidSinpeCronAuthorization("Bearer sinpe-cron-secret"), true);
    assert.equal(hasValidSinpeCronAuthorization("Bearer incorrect"), false);
    assert.equal(hasValidSinpeCronAuthorization(null), false);
  } finally {
    if (previousSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousSecret;
  }
});

test("SINPE persistence enforces tenancy, idempotency, and atomic matching", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050001_sinpe_checker.sql",
    "utf8"
  );
  assert.match(migration, /raw_hash text not null unique/);
  assert.match(migration, /unique index sinpe_payment_events_company_message_id_key/);
  assert.match(migration, /foreign key \(account_id, company_id\)/);
  assert.match(migration, /foreign key \(matched_request_id, company_id\)/);
  assert.match(migration, /request\.company_id = target_company_id/);
  assert.match(migration, /request\.status = 'pending'/);
  assert.match(migration, /request\.expires_at > now\(\)/);
  assert.match(migration, /request\.amount = target_amount/);
  assert.match(migration, /for update/);
  assert.match(migration, /on conflict do nothing/);
  assert.match(migration, /to service_role/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
});

test("SINPE reference matching is strict when the payment detail includes it", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050004_sinpe_request_reference_matching.sql",
    "utf8"
  );

  assert.match(migration, /target_request_reference text/);
  assert.match(migration, /target_request_reference is null[\s\S]*request\.reference = target_request_reference/);
  assert.match(migration, /request\.amount = target_amount/);
  assert.match(migration, /then 30 else 0 end/);
});
