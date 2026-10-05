import "server-only";

import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";

import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSinpeCredential } from "./credential-crypto.ts";
import { sinpeEmailText } from "./email-content.ts";
import { createSinpeRawHash } from "./message.ts";
import { parseSinpeEmail, type SinpeParsedEvent } from "./parsers/index.ts";

const MAX_MESSAGES_PER_RUN = 25;
const IMAP_CONNECTION_TIMEOUT_MS = 15_000;
const IMAP_GREETING_TIMEOUT_MS = 10_000;
const IMAP_SOCKET_TIMEOUT_MS = 30_000;

type PaymentAccount = {
  id: string;
  company_id: string;
  bank: string;
};

type MailboxIntegration = {
  id: string;
  company_id: string;
  account_id: string;
  imap_host: string;
  imap_port: number;
  imap_secure: boolean;
  username: string;
  password_ciphertext: string;
  password_iv: string;
  password_auth_tag: string;
  sinpe_payment_accounts: PaymentAccount | PaymentAccount[] | null;
};

export interface SinpeMailboxSyncResult {
  scanned: number;
  processed: number;
  duplicates: number;
  failed: number;
  mailboxes: number;
}

function getEncryptionKey() {
  const key = process.env.SINPE_CREDENTIAL_ENCRYPTION_KEY;
  if (!key) throw new Error("SINPE_CREDENTIAL_ENCRYPTION_KEY_MISSING");
  return key;
}

function bounded(value: string | null, length: number) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, length) : null;
}

function structuredParsedData(parsed: SinpeParsedEvent) {
  return {
    bank: parsed.bank,
    amount: parsed.amount,
    payerName: bounded(parsed.payerName, 500),
    payerPhone: bounded(parsed.payerPhone, 50),
    requestReference: bounded(parsed.requestReference, 100),
    transactionId: bounded(parsed.transactionId, 200),
    transactionAt: parsed.transactionAt?.toISOString() ?? null,
    confidence: parsed.confidence,
  };
}

async function getActiveIntegrations() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sinpe_mailbox_integrations")
    .select(`
      id, company_id, account_id, imap_host, imap_port, imap_secure, username,
      password_ciphertext, password_iv, password_auth_tag,
      sinpe_payment_accounts!inner(id, company_id, bank)
    `)
    .eq("active", true)
    .eq("sinpe_payment_accounts.active", true);

  if (error) throw new Error("SINPE_INTEGRATION_LOOKUP_FAILED");
  return (data ?? []) as unknown as MailboxIntegration[];
}

async function savePaymentEvent(
  account: PaymentAccount,
  mail: ParsedMail,
  parsed: SinpeParsedEvent,
  text: string
) {
  const rawHash = createSinpeRawHash({
    aliasKey: account.id,
    subject: mail.subject ?? "",
    text,
  });
  const processingError = parsed.amount === null
    ? "No verifiable SINPE amount could be extracted"
    : null;
  const parsedData = structuredParsedData(parsed);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("record_sinpe_payment_event", {
    target_company_id: account.company_id,
    target_bank: parsed.bank ?? account.bank,
    target_amount: parsed.amount,
    target_payer_name: parsedData.payerName,
    target_payer_phone: parsedData.payerPhone,
    target_request_reference: parsedData.requestReference,
    target_transaction_id: parsedData.transactionId,
    target_transaction_at: parsedData.transactionAt,
    target_email_message_id: bounded(mail.messageId ?? null, 998),
    target_raw_hash: rawHash,
    target_confidence: parsed.confidence,
    target_parsed_data: parsedData,
    target_processing_error: processingError,
  });

  if (error || !Array.isArray(data) || data.length !== 1) {
    throw new Error("SINPE_EVENT_PERSIST_FAILED");
  }

  return data[0] as { duplicate: boolean };
}

async function processMessage(source: Buffer, account: PaymentAccount) {
  const mail = await simpleParser(source);
  const text = sinpeEmailText(mail);
  const parsed = parseSinpeEmail(
    { subject: mail.subject ?? "", text },
    account.bank.toLowerCase()
  );
  if (
    parsed.amount === null &&
    parsed.transactionId === null &&
    parsed.requestReference === null
  ) return null;
  return savePaymentEvent(account, mail, parsed, text);
}

function integrationAccount(integration: MailboxIntegration) {
  const account = Array.isArray(integration.sinpe_payment_accounts)
    ? integration.sinpe_payment_accounts[0]
    : integration.sinpe_payment_accounts;
  if (!account || account.company_id !== integration.company_id) {
    throw new Error("SINPE_INTEGRATION_ACCOUNT_INVALID");
  }
  return account;
}

function mailboxSearchCriteria(account: PaymentAccount) {
  return account.bank.toLowerCase().includes("popular")
    ? { seen: false, subject: "Comprobante" }
    : { seen: false };
}

async function recordSyncResult(integrationId: string, error: string | null) {
  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("sinpe_mailbox_integrations")
    .update({
      last_synced_at: new Date().toISOString(),
      last_error: error?.slice(0, 500) ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", integrationId);
  if (updateError) throw new Error("SINPE_SYNC_STATUS_UPDATE_FAILED");
}

async function syncIntegration(
  integration: MailboxIntegration,
  result: SinpeMailboxSyncResult
) {
  const password = decryptSinpeCredential({
    ciphertext: integration.password_ciphertext,
    iv: integration.password_iv,
    authTag: integration.password_auth_tag,
  }, getEncryptionKey());
  const client = new ImapFlow({
    host: integration.imap_host,
    port: integration.imap_port,
    secure: integration.imap_secure,
    connectionTimeout: IMAP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: IMAP_GREETING_TIMEOUT_MS,
    socketTimeout: IMAP_SOCKET_TIMEOUT_MS,
    auth: { user: integration.username, pass: password },
    logger: false,
  });
  client.on("error", () => undefined);
  const account = integrationAccount(integration);

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const unseenUids = await client.search(mailboxSearchCriteria(account), { uid: true });
      const selectedUids = (Array.isArray(unseenUids) ? unseenUids : [])
        .slice(-MAX_MESSAGES_PER_RUN);
      result.scanned = selectedUids.length;

      for (const uid of selectedUids.toReversed()) {
        try {
          const message = await client.fetchOne(
            uid,
            { uid: true, source: true },
            { uid: true }
          );
          if (!message || !message.source) {
            throw new Error("SINPE_MESSAGE_SOURCE_MISSING");
          }

          const saved = await processMessage(message.source, account);
          await client.messageFlagsAdd(message.uid, ["\\Seen"], { uid: true });
          if (!saved) continue;
          result.processed += 1;
          if (saved.duplicate) result.duplicates += 1;
        } catch {
          result.failed += 1;
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    client.close();
  }
}

export async function syncSinpeMailbox(): Promise<SinpeMailboxSyncResult> {
  const integrations = await getActiveIntegrations();
  const result: SinpeMailboxSyncResult = {
    scanned: 0,
    processed: 0,
    duplicates: 0,
    failed: 0,
    mailboxes: integrations.length,
  };

  for (const integration of integrations) {
    try {
      await syncIntegration(integration, result);
      await recordSyncResult(integration.id, null);
    } catch (error) {
      result.failed += 1;
      const message = error instanceof Error ? error.message : "Mailbox sync failed";
      await recordSyncResult(integration.id, message).catch(() => undefined);
    }
  }

  return result;
}
