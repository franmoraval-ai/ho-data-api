import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { createAdminClient } from "@/lib/supabase/admin";

const stageMessages: Record<string, (name: string, job: string, note: string | null) => string> = {
  qualified: (name, job) => `¡Hola, ${name}! ✅ Tu postulación para *${job}* fue calificada y continúa en el proceso. RR.HH. te contactará para el siguiente paso.`,
  interview_pending: (name, job) => `¡Hola, ${name}! Tu postulación para *${job}* avanzó a entrevista. 📅 RR.HH. te contactará para coordinar la fecha y hora.`,
  offer: (name, job) => `¡Hola, ${name}! Tu postulación para *${job}* avanzó a la etapa de oferta. 🎉 RR.HH. se comunicará contigo para explicarte las condiciones.`,
  hired: (name, job) => `¡Felicidades, ${name}! 🎉 Tu proceso para *${job}* fue aprobado y quedaste registrado(a) como contratado(a). RR.HH. te confirmará los detalles de ingreso.`,
  rejected: (name, job, note) => `Hola, ${name}. Te informamos que tu postulación para *${job}* fue cerrada y no continúa en el proceso de selección.${note ? `\n\nMotivo informado por RR.HH.: ${note}` : ""}\n\nAgradecemos tu interés. Podés escribir *nuevas vacantes* para consultar otras oportunidades.`,
  withdrawn: (name, job) => `Hola, ${name}. Confirmamos el retiro de tu postulación para *${job}*. Si deseás volver a participar, podés escribir *nuevas vacantes*.`,
};

export function hasRecruitmentStageNotification(stageKey: string) { return Boolean(stageMessages[stageKey]); }

export async function sendRecruitmentStageNotification(args: { applicationId: string; companyId: string; note: string | null; stageKey: string }) {
  const buildMessage = stageMessages[args.stageKey];
  if (!buildMessage) return null;
  const admin = createAdminClient();
  const { data: application } = await admin.from("recruitment_job_applications").select("candidate_id,job_id")
    .eq("id", args.applicationId).eq("company_id", args.companyId).maybeSingle();
  if (!application) throw new Error("Recruitment application missing");
  const [{ data: candidate }, { data: job }] = await Promise.all([
    admin.from("recruitment_candidate_profiles").select("contact_id,whatsapp_conversation_id,phone,first_name,last_name")
      .eq("id", application.candidate_id).eq("company_id", args.companyId).maybeSingle(),
    admin.from("recruitment_job_openings").select("title").eq("id", application.job_id).eq("company_id", args.companyId).maybeSingle(),
  ]);
  if (!candidate?.contact_id || !candidate.whatsapp_conversation_id || !candidate.phone) throw new Error("Candidate has no WhatsApp conversation");
  const { data: conversation } = await admin.from("conversations").select("whatsapp_number_id")
    .eq("id", candidate.whatsapp_conversation_id).eq("company_id", args.companyId).maybeSingle();
  const { data: channel } = conversation?.whatsapp_number_id ? await admin.from("whatsapp_numbers")
    .select("phone_number_id,waba_id,company_id").eq("id", conversation.whatsapp_number_id)
    .eq("company_id", args.companyId).eq("active", true).maybeSingle() : { data: null };
  if (!channel?.phone_number_id) throw new Error("Active WhatsApp number missing");
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!supabaseUrl || !secret) throw new Error("Supabase server configuration missing");
  const headers = { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  const integrationToken = channel.waba_id && encryptionKey ? await getMetaIntegrationAccessToken({ companyId: channel.company_id, encryptionKey, headers, supabaseUrl, wabaId: channel.waba_id }) : null;
  const accessToken = integrationToken ?? process.env.WHATSAPP_ACCESS_TOKEN ?? null;
  if (!accessToken) throw new Error("WhatsApp credential unavailable");
  const replyText = buildMessage(candidate.first_name, job?.title ?? "el proceso de selección", args.note);
  const { data: previous } = await admin.from("messages").select("whatsapp_message_id")
    .eq("company_id", args.companyId).eq("conversation_id", candidate.whatsapp_conversation_id)
    .eq("direction", "outbound").eq("message_text", replyText).limit(1).maybeSingle();
  if (previous?.whatsapp_message_id) return previous.whatsapp_message_id;
  const response = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${channel.phone_number_id}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: candidate.phone, type: "text", text: { preview_url: false, body: replyText } }),
  });
  const payload = await response.json() as { messages?: Array<{ id?: string }>; error?: { message?: string } };
  const messageId = payload.messages?.[0]?.id;
  if (!response.ok || !messageId) throw new Error(payload.error?.message ?? "Meta stage notification failed");
  const { error: saveError } = await admin.from("messages").upsert({
    company_id: args.companyId, contact_id: candidate.contact_id, conversation_id: candidate.whatsapp_conversation_id,
    whatsapp_message_id: messageId, phone_number: candidate.phone, contact_name: `${candidate.first_name} ${candidate.last_name ?? ""}`.trim(),
    message_type: "text", message_text: replyText, direction: "outbound", status: "sent", raw_payload: payload,
  }, { onConflict: "whatsapp_message_id" });
  if (saveError) throw new Error("Stage notification persistence failed");
  await admin.from("conversations").update({ last_message_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", candidate.whatsapp_conversation_id).eq("company_id", args.companyId);
  return messageId;
}
