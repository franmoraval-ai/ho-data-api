import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";

type OutboxRequest = {
  id: string;
  company_id: string;
  application_id: string;
  whatsapp_message_id: string | null;
};

export async function processRecruitmentDocumentRequests(limit = 10) {
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secret) return { claimed: 0, processed: 0, failed: 0 };
  const headers = { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  const claimResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/claim_recruitment_document_requests`, {
    method: "POST",
    headers,
    body: JSON.stringify({ claim_limit: limit }),
  });
  if (!claimResponse.ok) throw new Error("Recruitment document outbox claim failed");
  const requests = await claimResponse.json() as OutboxRequest[];
  let processed = 0;

  for (const request of requests) {
    try {
      await processRequest(request, supabaseUrl, headers);
      await completeRequest(request.id, null, supabaseUrl, headers);
      processed += 1;
    } catch (error) {
      await completeRequest(
        request.id,
        error instanceof Error ? error.message : "Unknown recruitment document request error",
        supabaseUrl,
        headers
      );
    }
  }
  return { claimed: requests.length, processed, failed: requests.length - processed };
}

async function processRequest(
  request: OutboxRequest,
  supabaseUrl: string,
  headers: Record<string, string>
) {
  const application = await getOne<{ candidate_id: string }>(
    `${supabaseUrl}/rest/v1/recruitment_job_applications?id=eq.${request.application_id}&company_id=eq.${request.company_id}&select=candidate_id`,
    headers
  );
  const candidate = await getOne<{
    contact_id: string; whatsapp_conversation_id: string; phone: string; first_name: string; last_name: string | null;
  }>(
    `${supabaseUrl}/rest/v1/recruitment_candidate_profiles?id=eq.${application.candidate_id}&company_id=eq.${request.company_id}` +
      `&select=contact_id,whatsapp_conversation_id,phone,first_name,last_name`,
    headers
  );
  const conversation = await getOne<{ whatsapp_number_id: string }>(
    `${supabaseUrl}/rest/v1/conversations?id=eq.${candidate.whatsapp_conversation_id}&select=whatsapp_number_id`,
    headers
  );
  const channel = await getOne<{ phone_number_id: string; waba_id: string | null; company_id: string }>(
    `${supabaseUrl}/rest/v1/whatsapp_numbers?id=eq.${conversation.whatsapp_number_id}&select=phone_number_id,waba_id,company_id`,
    headers
  );
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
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
  if (!accessToken) throw new Error("WhatsApp credential unavailable for recruitment document request");
  const requirement = await getOne<{ label: string }>(
    `${supabaseUrl}/rest/v1/recruitment_document_requirements?company_id=eq.${request.company_id}` +
      `&application_id=eq.${request.application_id}&status=eq.pending&select=label&order=position.asc&limit=1`,
    headers
  );
  const replyText =
    `¡Buenas noticias! Su postulación avanzó a preselección. Para completar su expediente, envíe los documentos uno por uno.\n\nPrimero: *${requirement.label}*.\n\nPuede enviar una foto clara o un archivo PDF.`;

  let messageId = request.whatsapp_message_id;
  let rawPayload: unknown = null;
  if (!messageId) {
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
    rawPayload = await response.json();
    messageId = (rawPayload as { messages?: Array<{ id?: string }> }).messages?.[0]?.id ?? null;
    if (!response.ok || !messageId) throw new Error("Meta recruitment document request failed");
    const checkpoint = await fetch(
      `${supabaseUrl}/rest/v1/recruitment_document_request_outbox?id=eq.${request.id}`,
      {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({ whatsapp_message_id: messageId, updated_at: new Date().toISOString() }),
      }
    );
    if (!checkpoint.ok) throw new Error("Recruitment document request checkpoint failed");
  }

  const messageResponse = await fetch(`${supabaseUrl}/rest/v1/messages?on_conflict=whatsapp_message_id`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({
      company_id: request.company_id,
      contact_id: candidate.contact_id,
      conversation_id: candidate.whatsapp_conversation_id,
      whatsapp_message_id: messageId,
      phone_number: candidate.phone,
      contact_name: `${candidate.first_name} ${candidate.last_name ?? ""}`.trim(),
      message_type: "text",
      message_text: replyText,
      direction: "outbound",
      status: "sent",
      raw_payload: rawPayload,
    }),
  });
  if (!messageResponse.ok) throw new Error("Recruitment document request message save failed");
  const applicationResponse = await fetch(
    `${supabaseUrl}/rest/v1/recruitment_job_applications?id=eq.${request.application_id}&company_id=eq.${request.company_id}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ document_request_sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
    }
  );
  if (!applicationResponse.ok) throw new Error("Recruitment document request application update failed");
}

async function getOne<T>(url: string, headers: Record<string, string>) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error("Recruitment document request lookup failed");
  const rows = await response.json() as T[];
  if (!rows[0]) throw new Error("Recruitment document request data missing");
  return rows[0];
}

async function completeRequest(
  id: string,
  error: string | null,
  supabaseUrl: string,
  headers: Record<string, string>
) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/complete_recruitment_document_request`, {
    method: "POST",
    headers,
    body: JSON.stringify({ target_id: id, failure_message: error }),
  });
  if (!response.ok) throw new Error("Recruitment document request completion failed");
}