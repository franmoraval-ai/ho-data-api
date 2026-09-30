import {
  hasValidOperationalNotificationAuthorization,
  parseOperationalNotification,
} from "@/lib/operational-notifications";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const apiKey = process.env.OPERATIONAL_NOTIFICATIONS_API_KEY;
  const phoneNumberId = process.env.OPERATIONAL_NOTIFICATIONS_PHONE_NUMBER_ID;

  if (!apiKey || !phoneNumberId) {
    console.error("Operational notification ingestion is not configured");
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  }

  if (
    !hasValidOperationalNotificationAuthorization(
      request.headers.get("authorization"),
      apiKey
    )
  ) {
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
  const admin = createAdminClient();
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