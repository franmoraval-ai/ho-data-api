import {
  getOperationalNotificationCredentialHash,
  hasValidOperationalNotificationAuthorization,
  parseOperationalNotification,
} from "@/lib/operational-notifications";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const credentialHash = getOperationalNotificationCredentialHash(authorization);
  if (!credentialHash) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const integration = await admin.rpc("resolve_operational_notification_phone_id", {
    target_key_hash: credentialHash,
  });
  if (integration.error) {
    console.error("Operational notification credential lookup failed", {
      code: integration.error.code,
      message: integration.error.message,
    });
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  }

  const legacyApiKey = process.env.OPERATIONAL_NOTIFICATIONS_API_KEY;
  const legacyPhoneNumberId = process.env.OPERATIONAL_NOTIFICATIONS_PHONE_NUMBER_ID;
  const phoneNumberId = typeof integration.data === "string" && integration.data
    ? integration.data
    : hasValidOperationalNotificationAuthorization(authorization, legacyApiKey)
      ? legacyPhoneNumberId
      : null;
  if (!phoneNumberId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseOperationalNotification(payload);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const notification = parsed.value;
  const { data, error } = await admin.rpc("record_operational_notification", {
    target_phone_number_id: phoneNumberId,
    target_message_id: notification.whatsapp_message_id,
    target_message_text: notification.message_text,
    target_supervisor_name: notification.supervisor_name,
    target_recipient_name: notification.recipient_name,
    target_recipient_phone: notification.recipient_phone,
    target_site: notification.site,
    target_category: notification.category,
    target_priority: notification.priority,
    target_sent_at: notification.sent_at,
  });

  if (error) {
    console.error("Operational notification ingestion failed", {
      code: error.code,
      message: error.message,
    });
    return Response.json({ error: "Persistence unavailable" }, { status: 503 });
  }

  if (!data) {
    return Response.json({ error: "Notification channel unavailable" }, { status: 503 });
  }

  return Response.json({ accepted: true }, { status: 201 });
}