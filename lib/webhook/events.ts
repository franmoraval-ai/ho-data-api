type WebhookRecord = Record<string, unknown>;

export type WhatsAppWebhookEvent = {
  payload: WebhookRecord;
  messageId?: string;
  partitionKey: string;
};

function isRecord(value: unknown): value is WebhookRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecords(value: unknown): WebhookRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function splitWhatsAppWebhookEvents(body: unknown): WhatsAppWebhookEvent[] {
  if (!isRecord(body)) return [];

  const events: WhatsAppWebhookEvent[] = [];
  for (const entry of asRecords(body.entry)) {
    for (const change of asRecords(entry.changes)) {
      const value = isRecord(change.value) ? change.value : {};
      const metadata = isRecord(value.metadata) ? value.metadata : {};
      const phoneNumberId = typeof metadata.phone_number_id === "string"
        ? metadata.phone_number_id
        : "unknown";

      for (const message of asRecords(value.messages)) {
        const messageId = typeof message.id === "string" ? message.id.trim() : "";
        const sender = typeof message.from === "string" ? message.from.trim() : "unknown";
        events.push({
          payload: {
            ...body,
            entry: [{
              ...entry,
              changes: [{
                ...change,
                value: { ...value, messages: [message], statuses: undefined },
              }],
            }],
          },
          messageId: messageId || undefined,
          partitionKey: `contact:${phoneNumberId}:${sender}`,
        });
      }

      for (const echo of asRecords(value.message_echoes)) {
        const messageId = typeof echo.id === "string" ? echo.id.trim() : "";
        const recipient = typeof echo.to === "string" ? echo.to.trim() : "unknown";
        events.push({
          payload: {
            ...body,
            entry: [{
              ...entry,
              changes: [{
                ...change,
                value: {
                  ...value,
                  message_echoes: [echo],
                  messages: undefined,
                  statuses: undefined,
                },
              }],
            }],
          },
          messageId: messageId || undefined,
          partitionKey: `contact:${phoneNumberId}:${recipient}`,
        });
      }

      for (const status of asRecords(value.statuses)) {
        const statusMessageId = typeof status.id === "string" ? status.id.trim() : "unknown";
        events.push({
          payload: {
            ...body,
            entry: [{
              ...entry,
              changes: [{
                ...change,
                value: { ...value, messages: undefined, statuses: [status] },
              }],
            }],
          },
          partitionKey: `status:${phoneNumberId}:${statusMessageId}`,
        });
      }
    }
  }

  return events.length
    ? events
    : [{ payload: body, partitionKey: "webhook:unclassified" }];
}