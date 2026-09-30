import { createHash, timingSafeEqual } from "node:crypto";

const priorities = new Set(["low", "normal", "high", "critical"]);

export type OperationalNotificationInput = {
  whatsapp_message_id: string;
  message_text: string;
  supervisor_name: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  site: string | null;
  category: string | null;
  priority: string;
  sent_at: string;
};

type ParseResult =
  | { ok: true; value: OperationalNotificationInput }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(
  value: unknown,
  field: string,
  maxLength: number
): { value: string } | { error: string } {
  if (typeof value !== "string" || !value.trim()) {
    return { error: `${field} is required` };
  }

  const normalized = value.trim();
  return normalized.length <= maxLength
    ? { value: normalized }
    : { error: `${field} exceeds ${maxLength} characters` };
}

function optionalString(
  value: unknown,
  field: string,
  maxLength: number
): { value: string | null } | { error: string } {
  if (value === undefined || value === null || value === "") {
    return { value: null };
  }

  if (typeof value !== "string") {
    return { error: `${field} must be a string` };
  }

  const normalized = value.trim();
  return normalized.length <= maxLength
    ? { value: normalized || null }
    : { error: `${field} exceeds ${maxLength} characters` };
}

export function hasValidOperationalNotificationAuthorization(
  authorization: string | null,
  expectedSecret: string | undefined
) {
  const provided = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  if (!expectedSecret || !provided) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedSecret);
  const providedBuffer = Buffer.from(provided);

  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

export function parseOperationalNotification(payload: unknown): ParseResult {
  if (!isRecord(payload)) {
    return { ok: false, error: "JSON object expected" };
  }

  const messageId = requiredString(
    payload.whatsapp_message_id,
    "whatsapp_message_id",
    255
  );
  if ("error" in messageId) return { ok: false, error: messageId.error };

  const messageText = requiredString(payload.message_text, "message_text", 4000);
  if ("error" in messageText) return { ok: false, error: messageText.error };

  const supervisorName = optionalString(payload.supervisor_name, "supervisor_name", 200);
  if ("error" in supervisorName) return { ok: false, error: supervisorName.error };

  const recipientName = optionalString(payload.recipient_name, "recipient_name", 200);
  if ("error" in recipientName) return { ok: false, error: recipientName.error };

  const recipientPhone = optionalString(payload.recipient_phone, "recipient_phone", 40);
  if ("error" in recipientPhone) return { ok: false, error: recipientPhone.error };

  const site = optionalString(payload.site, "site", 200);
  if ("error" in site) return { ok: false, error: site.error };

  const category = optionalString(payload.category, "category", 100);
  if ("error" in category) return { ok: false, error: category.error };

  const priority = payload.priority ?? "normal";
  if (typeof priority !== "string" || !priorities.has(priority)) {
    return { ok: false, error: "priority is invalid" };
  }

  if (typeof payload.sent_at !== "string") {
    return { ok: false, error: "sent_at is required" };
  }

  const sentAt = new Date(payload.sent_at);
  if (Number.isNaN(sentAt.getTime())) {
    return { ok: false, error: "sent_at must be a valid date" };
  }

  return {
    ok: true,
    value: {
      whatsapp_message_id: messageId.value,
      message_text: messageText.value,
      supervisor_name: supervisorName.value,
      recipient_name: recipientName.value,
      recipient_phone: recipientPhone.value,
      site: site.value,
      category: category.value,
      priority,
      sent_at: sentAt.toISOString(),
    },
  };
}

export function getOperationalNotificationCredentialHash(
  authorization: string | null
) {
  const provided = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";

  return provided
    ? createHash("sha256").update(provided).digest("hex")
    : null;
}