import { createHash, timingSafeEqual } from "node:crypto";

export type WebhookEvent = {
  event_key: string;
  payload: unknown;
  attempts: number;
  reply_message_id: string | null;
};

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error("Supabase webhook inbox config missing");
  }

  return {
    baseUrl: `${url}/rest/v1`,
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
  };
}

async function parseEventRows(response: Response): Promise<WebhookEvent[]> {
  if (!response.ok) {
    throw new Error(`Webhook inbox request failed with ${response.status}`);
  }

  const rows: unknown = await response.json();
  return Array.isArray(rows) ? (rows as WebhookEvent[]) : [];
}

export function createWebhookEventKey(
  rawBody: string,
  messageId?: string
): string {
  return messageId?.trim()
    ? `whatsapp:${messageId}`
    : `payload:${createHash("sha256").update(rawBody).digest("hex")}`;
}

export function hasValidCronAuthorization(authorization: string | null) {
  const cronSecret = process.env.CRON_SECRET;
  const provided = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  if (!cronSecret || !provided) {
    return false;
  }

  const expectedBuffer = Buffer.from(cronSecret);
  const providedBuffer = Buffer.from(provided);

  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

export async function enqueueWebhookEvent(
  eventKey: string,
  payload: unknown,
  partitionKey = "webhook:unclassified"
) {
  const { baseUrl, headers } = getSupabaseConfig();
  const response = await fetch(
    `${baseUrl}/webhook_events?on_conflict=event_key`,
    {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({
        event_key: eventKey,
        partition_key: partitionKey,
        payload,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Webhook enqueue failed with ${response.status}`);
  }
}

export async function claimWebhookEvent(eventKey: string) {
  const { baseUrl, headers } = getSupabaseConfig();
  const rows = await parseEventRows(
    await fetch(`${baseUrl}/rpc/claim_webhook_event`, {
      method: "POST",
      headers,
      body: JSON.stringify({ target_event_key: eventKey }),
    })
  );

  return rows[0] ?? null;
}

export async function claimPendingWebhookEvents(limit = 10) {
  const { baseUrl, headers } = getSupabaseConfig();
  return parseEventRows(
    await fetch(`${baseUrl}/rpc/claim_pending_webhook_events`, {
      method: "POST",
      headers,
      body: JSON.stringify({ claim_limit: limit }),
    })
  );
}

export async function completeWebhookEvent(
  eventKey: string,
  failureMessage: string | null
) {
  const { baseUrl, headers } = getSupabaseConfig();
  const response = await fetch(`${baseUrl}/rpc/complete_webhook_event`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      target_event_key: eventKey,
      failure_message: failureMessage,
    }),
  });

  if (!response.ok) {
    throw new Error(`Webhook completion failed with ${response.status}`);
  }
}

export async function markWebhookReplySent(
  eventKey: string,
  messageId: string
) {
  const { baseUrl, headers } = getSupabaseConfig();
  const response = await fetch(`${baseUrl}/rpc/mark_webhook_reply_sent`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      target_event_key: eventKey,
      whatsapp_message_id: messageId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Webhook reply checkpoint failed with ${response.status}`);
  }
}