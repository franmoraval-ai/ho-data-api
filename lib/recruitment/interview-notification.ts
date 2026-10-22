import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { createAdminClient } from "@/lib/supabase/admin";

export async function sendRecruitmentInterviewNotification(args: {
  applicationId: string;
  companyId: string;
  durationMinutes: number;
  location: string | null;
  scheduledAt: string;
  action?: "scheduled" | "rescheduled" | "cancelled";
  interviewId?: string;
}) {
  const admin = createAdminClient();
  const { data: application } = await admin
    .from("recruitment_job_applications")
    .select("candidate_id, job_id")
    .eq("id", args.applicationId)
    .eq("company_id", args.companyId)
    .maybeSingle();
  if (!application) throw new Error("Recruitment application missing");

  const [{ data: candidate }, { data: job }] = await Promise.all([
    admin
      .from("recruitment_candidate_profiles")
      .select("contact_id, whatsapp_conversation_id, phone, first_name, last_name")
      .eq("id", application.candidate_id)
      .eq("company_id", args.companyId)
      .maybeSingle(),
    admin
      .from("recruitment_job_openings")
      .select("title")
      .eq("id", application.job_id)
      .eq("company_id", args.companyId)
      .maybeSingle(),
  ]);
  if (!candidate?.contact_id || !candidate.whatsapp_conversation_id || !candidate.phone) {
    throw new Error("Candidate has no WhatsApp conversation");
  }

  const { data: conversation } = await admin
    .from("conversations")
    .select("whatsapp_number_id")
    .eq("id", candidate.whatsapp_conversation_id)
    .eq("company_id", args.companyId)
    .maybeSingle();
  if (!conversation?.whatsapp_number_id) throw new Error("WhatsApp conversation channel missing");

  const { data: channel } = await admin
    .from("whatsapp_numbers")
    .select("phone_number_id, waba_id, company_id")
    .eq("id", conversation.whatsapp_number_id)
    .eq("company_id", args.companyId)
    .eq("active", true)
    .maybeSingle();
  if (!channel?.phone_number_id) throw new Error("Active WhatsApp number missing");

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!supabaseUrl || !secret) throw new Error("Supabase server configuration missing");
  const headers = {
    apikey: secret,
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
  const integrationToken = channel.waba_id && encryptionKey
    ? await getMetaIntegrationAccessToken({
        companyId: channel.company_id,
        encryptionKey,
        headers,
        supabaseUrl,
        wabaId: channel.waba_id,
      })
    : null;
  const accessToken = integrationToken ?? process.env.WHATSAPP_ACCESS_TOKEN ?? null;
  if (!accessToken) throw new Error("WhatsApp credential unavailable");

  const scheduledDate = new Date(args.scheduledAt);
  const dateText = new Intl.DateTimeFormat("es-CR", {
    dateStyle: "full",
    timeZone: "America/Costa_Rica",
  }).format(scheduledDate);
  const timeText = new Intl.DateTimeFormat("es-CR", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Costa_Rica",
  }).format(scheduledDate);
  const action = args.action ?? "scheduled";
  const replyText = [
    action === "cancelled" ? `Hola, ${candidate.first_name}. Tu entrevista fue cancelada. RR.HH. te contactará para coordinar una nueva fecha.` :
      `¡Hola, ${candidate.first_name}! 📅 Tu cita de entrevista fue ${action === "rescheduled" ? "reprogramada" : "programada"}.`,
    `*Vacante:* ${job?.title ?? "Proceso de selección"}`,
    `*Fecha:* ${dateText}`,
    `*Hora:* ${timeText}`,
    ...(action === "cancelled" ? [] : [
      `*Duración aproximada:* ${args.durationMinutes} minutos`,
      `*Lugar o enlace:* ${args.location ?? "RR.HH. te confirmará el lugar o enlace por este medio."}`,
      "Por favor, confirmá tu asistencia respondiendo a este mensaje.",
    ]),
  ].join("\n");

  let existingQuery = admin
    .from("messages")
    .select("whatsapp_message_id")
    .eq("company_id", args.companyId)
    .eq("conversation_id", candidate.whatsapp_conversation_id)
    .eq("direction", "outbound");
  existingQuery = args.interviewId
    ? existingQuery.contains("raw_payload", { recruitment_interview_notification: { interview_id: args.interviewId, action } })
    : existingQuery.eq("message_text", replyText);
  const { data: existingMessage } = await existingQuery.limit(1).maybeSingle();
  if (existingMessage?.whatsapp_message_id) return existingMessage.whatsapp_message_id;

  const response = await fetch(
    `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${channel.phone_number_id}/messages`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: candidate.phone,
        type: "text",
        text: { preview_url: false, body: replyText },
      }),
    }
  );
  const payload = await response.json() as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  const messageId = payload.messages?.[0]?.id;
  if (!response.ok || !messageId) throw new Error(payload.error?.message ?? "Meta interview notification failed");

  const { error: messageError } = await admin.from("messages").upsert({
    company_id: args.companyId,
    contact_id: candidate.contact_id,
    conversation_id: candidate.whatsapp_conversation_id,
    whatsapp_message_id: messageId,
    phone_number: candidate.phone,
    contact_name: `${candidate.first_name} ${candidate.last_name ?? ""}`.trim(),
    message_type: "text",
    message_text: replyText,
    direction: "outbound",
    status: "sent",
    raw_payload: args.interviewId ? { ...payload, recruitment_interview_notification: { interview_id: args.interviewId, action } } : payload,
  }, { onConflict: "whatsapp_message_id" });
  if (messageError) throw new Error("Interview notification message persistence failed");

  await admin.from("conversations").update({
    last_message_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", candidate.whatsapp_conversation_id).eq("company_id", args.companyId);

  return messageId;
}
