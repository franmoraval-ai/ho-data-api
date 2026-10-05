import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("SINPE mailbox persists before marking email as seen", async () => {
  const mailbox = await readFile("lib/sinpe/mailbox.ts", "utf8");
  const persistPosition = mailbox.indexOf("await processMessage(message.source, account)");
  const seenPosition = mailbox.indexOf("messageFlagsAdd(message.uid");

  assert.ok(persistPosition >= 0);
  assert.ok(seenPosition > persistPosition);
  assert.match(mailbox, /mailboxSearchCriteria\(account\)/);
  assert.match(mailbox, /subject: "Comprobante"/);
  assert.match(mailbox, /selectedUids\.toReversed\(\)/);
  assert.match(mailbox, /fetchOne\(/);
  assert.match(mailbox, /parsed\.amount === null &&\s+parsed\.transactionId === null &&\s+parsed\.requestReference === null/);
  assert.match(mailbox, /savePaymentEvent\(account, mail, parsed, text\)/);
  assert.match(mailbox, /record_sinpe_payment_event/);
  assert.match(mailbox, /sinpe_mailbox_integrations/);
  assert.match(mailbox, /account\.company_id !== integration\.company_id/);
  assert.match(mailbox, /decryptSinpeCredential/);
  assert.doesNotMatch(mailbox, /SINPE_IMAP_(?:HOST|PORT|USER|PASSWORD)/);
  assert.doesNotMatch(mailbox, /SINPE_ALIAS_ADDRESS/);
  assert.doesNotMatch(mailbox, /console\.(?:log|error)/);
  assert.doesNotMatch(mailbox, /target_parsed_data:\s*mail\.text/);
});

test("SINPE cron is Node-only and protected before mailbox access", async () => {
  const route = await readFile("app/api/cron/sinpe-email/route.ts", "utf8");
  const authorizationPosition = route.indexOf("hasValidSinpeCronAuthorization");
  const syncPosition = route.indexOf("syncSinpeMailbox()");

  assert.match(route, /export const runtime = "nodejs"/);
  assert.ok(authorizationPosition >= 0);
  assert.ok(syncPosition > authorizationPosition);
  assert.match(route, /status: 401/);
});
