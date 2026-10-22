"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { extractCandidateNameFromMessages, splitCandidateName } from "@/lib/recruitment/candidate-name";
import { classifyRecruitmentDocument } from "@/lib/recruitment/document-classification";
import { storeRecruitmentWhatsAppDocument } from "@/lib/recruitment/whatsapp-documents";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { decryptMetaAccessToken } from "@/lib/meta/embedded-signup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ConversationReplyState = { error?: string; success?: string };
export type ConversationDeleteState = { error?: string };

export async function moderateConversationMessage(formData: FormData): Promise<void> {
  const messageId = formData.get("message_id");
  const operation = formData.get("operation");
  if (typeof messageId !== "string" || (operation !== "void" && operation !== "delete")) return;
  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (!membership.isInternal && !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))) return;
  const admin = createAdminClient();
  const { data: message } = await admin.from("messages")
    .select("id,conversation_id,direction,message_type,moderation_status")
    .eq("id", messageId).eq("company_id", membership.companyId).maybeSingle();
  if (!message || message.moderation_status !== "active") return;
  if (operation === "void" && message.direction !== "outbound") return;
  const moderationStatus = operation === "void" ? "voided" : "deleted";
  const { error } = await admin.from("messages").update({
    moderation_status: moderationStatus, moderated_at: new Date().toISOString(), moderated_by: membership.userId,
  }).eq("id", messageId).eq("company_id", membership.companyId).eq("moderation_status", "active");
  if (error) { console.error("Message moderation failed", { code: error.code, message: error.message }); return; }
  await admin.from("audit_events").insert({
    company_id: membership.companyId, actor_id: membership.userId,
    action: operation === "void" ? "message.voided" : "message.deleted_from_view",
    resource_type: "message", resource_id: messageId,
    details: { conversation_id: message.conversation_id, direction: message.direction, message_type: message.message_type },
  });
  revalidatePath("/conversations");
  revalidatePath("/settings/audit");
}

type MetaSendResponse = {
  messages?: Array<{ id?: string }>;
  error?: { message?: string };
};

export async function sendConversationReply(
  _previousState: ConversationReplyState,
  formData: FormData
): Promise<ConversationReplyState> {
  const conversationId = formData.get("conversation_id");
  const messageText = formData.get("message_text");
  const attachmentValue = formData.get("attachment");
  if (typeof conversationId !== "string" || typeof messageText !== "string") {
    return { error: "Datos de respuesta inválidos." };
  }

  const text = messageText.trim();
  const attachment = attachmentValue instanceof File && attachmentValue.size > 0
    ? attachmentValue
    : null;
  if (!text && !attachment) {
    return { error: "Escribe una respuesta o selecciona un archivo." };
  }
  if (text.length > (attachment ? 1024 : 4096)) {
    return { error: attachment
      ? "El comentario del archivo puede tener hasta 1024 caracteres."
      : "Escribe una respuesta de hasta 4096 caracteres." };
  }
  if (attachment && attachment.size > 10 * 1024 * 1024) {
    return { error: "El archivo no puede superar 10 MB." };
  }
  const allowedTypes = new Set([
    "image/jpeg", "image/png", "image/webp",
    "application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
  ]);
  if (attachment && !allowedTypes.has(attachment.type)) {
    return { error: "Formato no permitido. Usa imagen, PDF, Word, Excel o texto." };
  }

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) {
    return { error: "No tienes permiso para responder conversaciones." };
  }
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return { error: "El módulo de conversaciones no está disponible." };
  }

  const supabase = await createClient();
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, contact_id, whatsapp_number_id, is_active")
    .eq("id", conversationId)
    .eq("company_id", membership.companyId)
    .eq("is_active", true)
    .maybeSingle();
  if (!conversation) return { error: "La conversación ya no está activa." };

  const [{ data: contact }, { data: whatsappNumber }] = await Promise.all([
    supabase
      .from("contacts")
      .select("name, phone_number")
      .eq("id", conversation.contact_id)
      .eq("company_id", membership.companyId)
      .maybeSingle(),
    supabase
      .from("whatsapp_numbers")
      .select("phone_number_id, waba_id, active, mode")
      .eq("id", conversation.whatsapp_number_id)
      .eq("company_id", membership.companyId)
      .maybeSingle(),
  ]);
  if (!contact?.phone_number || !whatsappNumber?.phone_number_id || !whatsappNumber.waba_id) {
    return { error: "La conversación no tiene un canal de respuesta válido." };
  }
  if (!whatsappNumber.active || whatsappNumber.mode !== "commercial") {
    return { error: "El canal de conversaciones no está activo." };
  }

  const admin = createAdminClient();
  const { data: integration } = await admin
    .from("whatsapp_business_integrations")
    .select("token_ciphertext, token_iv, token_auth_tag, token_expires_at")
    .eq("company_id", membership.companyId)
    .eq("waba_id", whatsappNumber.waba_id)
    .eq("active", true)
    .maybeSingle();
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!integration || !encryptionKey) {
    return { error: "La credencial de WhatsApp no está disponible." };
  }
  if (integration.token_expires_at && new Date(integration.token_expires_at) <= new Date()) {
    return { error: "La credencial de WhatsApp expiró. Solicita reconectar la cuenta." };
  }

  let accessToken: string;
  try {
    accessToken = decryptMetaAccessToken({
      ciphertext: integration.token_ciphertext,
      iv: integration.token_iv,
      authTag: integration.token_auth_tag,
    }, encryptionKey);
  } catch {
    return { error: "No fue posible abrir la credencial de WhatsApp." };
  }

  const apiVersion = process.env.WHATSAPP_API_VERSION ?? "v26.0";
  let uploadedMediaId: string | null = null;
  let outgoingType = "text";
  if (attachment) {
    const uploadBody = new FormData();
    uploadBody.set("messaging_product", "whatsapp");
    uploadBody.set("type", attachment.type);
    uploadBody.set("file", attachment, attachment.name);
    try {
      const uploadResponse = await fetch(
        `https://graph.facebook.com/${apiVersion}/${whatsappNumber.phone_number_id}/media`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body: uploadBody,
        }
      );
      const uploadResult = await uploadResponse.json() as { id?: string; error?: { message?: string } };
      uploadedMediaId = uploadResult.id ?? null;
      if (!uploadResponse.ok || !uploadedMediaId) {
        console.error("Manual WhatsApp media upload failed", {
          status: uploadResponse.status,
          message: uploadResult.error?.message,
          companyId: membership.companyId,
          conversationId,
        });
        return { error: "WhatsApp rechazó el archivo. Revisa el formato o tamaño." };
      }
    } catch {
      return { error: "No fue posible subir el archivo a WhatsApp." };
    }
    outgoingType = attachment.type.startsWith("image/") ? "image" : "document";
  }

  let sendResponse: Response;
  try {
    const mediaContent = uploadedMediaId
      ? {
          id: uploadedMediaId,
          ...(text ? { caption: text } : {}),
          ...(outgoingType === "document" ? { filename: attachment?.name } : {}),
        }
      : null;
    sendResponse = await fetch(
      `https://graph.facebook.com/${apiVersion}/${whatsappNumber.phone_number_id}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: contact.phone_number,
          type: outgoingType,
          ...(mediaContent
            ? { [outgoingType]: mediaContent }
            : { text: { preview_url: false, body: text } }),
        }),
      }
    );
  } catch {
    return { error: "No fue posible conectar con WhatsApp." };
  }

  const sendResult = await sendResponse.json() as MetaSendResponse;
  const whatsappMessageId = sendResult.messages?.[0]?.id;
  if (!sendResponse.ok || !whatsappMessageId) {
    console.error("Manual WhatsApp reply failed", {
      status: sendResponse.status,
      message: sendResult.error?.message,
      companyId: membership.companyId,
      conversationId,
    });
    return { error: "WhatsApp rechazó la respuesta. Verifica la ventana de atención." };
  }

  const now = new Date().toISOString();
  const { error: messageError } = await admin.from("messages").upsert({
    company_id: membership.companyId,
    contact_id: conversation.contact_id,
    conversation_id: conversation.id,
    whatsapp_message_id: whatsappMessageId,
    phone_number: contact.phone_number,
    contact_name: contact.name,
    message_type: outgoingType,
    message_text: text || null,
    media_id: uploadedMediaId,
    media_mime_type: attachment?.type ?? null,
    media_filename: attachment?.name ?? null,
    direction: "outbound",
    status: "sent",
    raw_payload: sendResult,
  }, { onConflict: "whatsapp_message_id" });

  if (messageError) {
    console.error("Manual WhatsApp reply persistence failed", {
      code: messageError.code,
      companyId: membership.companyId,
      conversationId,
    });
    return { success: "Respuesta enviada. Actualiza la bandeja para verla en el historial." };
  }

  await Promise.all([
    admin.from("conversations").update({
      last_message_at: now,
      updated_at: now,
      automation_paused: true,
      automation_paused_at: now,
      automation_paused_by: membership.userId,
    }).eq("id", conversation.id).eq("company_id", membership.companyId),
    admin.from("audit_events").insert({
      company_id: membership.companyId,
      actor_id: membership.userId,
      action: "conversation.reply_sent",
      resource_type: "conversation",
      resource_id: conversation.id,
      details: { whatsapp_message_id: whatsappMessageId },
    }),
  ]);

  revalidatePath("/conversations");
  return { success: attachment ? "Archivo enviado." : "Respuesta enviada." };
}



export async function sendConversationToApplications(formData: FormData): Promise<void> {
  const conversationId = formData.get("conversation_id");
  const jobId = formData.get("job_id");
  if (typeof conversationId !== "string" || typeof jobId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return;
  }

  const admin = createAdminClient();
  const [{ data: conversation }, { data: job }] = await Promise.all([
    admin
      .from("conversations")
      .select("id, contact_id, whatsapp_number_id")
      .eq("id", conversationId)
      .eq("company_id", membership.companyId)
      .maybeSingle(),
    admin
      .from("recruitment_job_openings")
      .select("id")
      .eq("id", jobId)
      .eq("company_id", membership.companyId)
      .eq("status", "published")
      .maybeSingle(),
  ]);
  if (!conversation || !job) return;

  const [{ data: contact }, { data: intakeSession }, { data: conversationMessages }] = await Promise.all([
    admin
      .from("contacts")
      .select("name, phone_number")
      .eq("id", conversation.contact_id)
      .eq("company_id", membership.companyId)
      .maybeSingle(),
    admin
      .from("recruitment_whatsapp_sessions")
      .select("data")
      .eq("conversation_id", conversation.id)
      .eq("company_id", membership.companyId)
      .maybeSingle(),
    admin
      .from("messages")
      .select("message_text")
      .eq("conversation_id", conversation.id)
      .eq("company_id", membership.companyId)
      .eq("direction", "inbound")
      .order("created_at"),
  ]);
  if (!contact) return;

  const sessionData = intakeSession?.data as Record<string, string | null> | null;
  const nameFromSession = sessionData?.first_name
    ? { firstName: sessionData.first_name, lastName: sessionData.last_name ?? null }
    : null;
  const nameFromConversation = extractCandidateNameFromMessages(
    (conversationMessages ?? []).map((item) => item.message_text)
  );
  const nameFromWhatsApp = splitCandidateName(contact.name);
  const candidateName = nameFromSession ?? nameFromConversation ?? nameFromWhatsApp ?? {
    firstName: "Candidato",
    lastName: null,
  };
  const firstName = candidateName.firstName;
  const lastName = candidateName.lastName;

  const { data: applicationId, error } = await admin.rpc(
    "create_recruitment_whatsapp_application",
    {
      target_company_id: membership.companyId,
      target_contact_id: conversation.contact_id,
      target_conversation_id: conversation.id,
      target_job_id: job.id,
      target_first_name: firstName,
      target_last_name: lastName,
      target_phone: contact.phone_number,
    }
  );
  if (error || !applicationId) {
    console.error("Conversation recruitment conversion failed", {
      code: error?.code,
      companyId: membership.companyId,
      conversationId,
      jobId,
    });
    return;
  }

  let importedDocuments = 0;
  const { error: requirementError } = await admin.rpc("request_recruitment_documents", {
    target_company_id: membership.companyId,
    target_application_id: applicationId,
  });

  if (!requirementError) {
    const [
      { data: application },
      { data: requirements },
      { data: mediaMessages },
      { data: channel },
    ] = await Promise.all([
      admin
        .from("recruitment_job_applications")
        .select("candidate_id")
        .eq("id", applicationId)
        .eq("company_id", membership.companyId)
        .maybeSingle(),
      admin
        .from("recruitment_document_requirements")
        .select("id, document_kind, status, position")
        .eq("application_id", applicationId)
        .eq("company_id", membership.companyId)
        .eq("status", "pending")
        .order("position"),
      admin
        .from("messages")
        .select("whatsapp_message_id, media_id, media_filename, message_text, created_at")
        .eq("conversation_id", conversation.id)
        .eq("company_id", membership.companyId)
        .eq("direction", "inbound")
        .not("media_id", "is", null)
        .order("created_at"),
      admin
        .from("whatsapp_numbers")
        .select("company_id, waba_id")
        .eq("id", conversation.whatsapp_number_id)
        .maybeSingle(),
    ]);

    const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
    const headers = secret
      ? { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }
      : null;
    const integrationToken =
      channel?.waba_id && channel.company_id && encryptionKey && headers && supabaseUrl
        ? await getMetaIntegrationAccessToken({
            companyId: channel.company_id,
            encryptionKey,
            headers,
            supabaseUrl,
            wabaId: channel.waba_id,
          })
        : null;
    const accessToken = integrationToken;

    if (application?.candidate_id && requirements?.length && mediaMessages?.length &&
        supabaseUrl && headers && accessToken) {
      const usedRequirementIds = new Set<string>();
      const documentsToImport = mediaMessages.flatMap((message) => {
        if (!message.media_id || !message.whatsapp_message_id) return [];
        const documentKind = classifyRecruitmentDocument(
          [message.media_filename, message.message_text].filter(Boolean).join(" ")
        );
        const requirement = requirements.find(
          (candidateRequirement) =>
            candidateRequirement.document_kind === documentKind &&
            !usedRequirementIds.has(candidateRequirement.id)
        ) ?? null;
        if (requirement) usedRequirementIds.add(requirement.id);
        return [{ documentKind, requirement, message }];
      });

      for (const { documentKind, requirement, message } of documentsToImport) {
        try {
          await storeRecruitmentWhatsAppDocument({
            accessToken,
            apiVersion: process.env.WHATSAPP_API_VERSION ?? "v26.0",
            applicationId,
            candidateId: application.candidate_id,
            companyId: membership.companyId,
            fileName: message.media_filename ?? undefined,
            headers,
            mediaId: message.media_id,
            documentKind,
            requirementId: requirement?.id ?? null,
            supabaseUrl,
            whatsappMessageId: message.whatsapp_message_id,
          });
          importedDocuments += 1;
        } catch (documentError) {
          console.warn("Existing WhatsApp document could not be imported", {
            applicationId,
            messageId: message.whatsapp_message_id,
            message: documentError instanceof Error ? documentError.message : "unknown",
          });
        }
      }
    }
  }

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: "recruitment.application_created_from_conversation",
    resource_type: "recruitment_job_application",
    resource_id: applicationId,
    details: {
      conversation_id: conversation.id,
      job_id: job.id,
      imported_documents: importedDocuments,
    },
  });

  revalidatePath("/conversations");
  revalidatePath("/modules/recruitment");
  redirect("/modules/recruitment");
}

export async function resumeConversationAutomation(formData: FormData): Promise<void> {
  const conversationId = formData.get("conversation_id");
  if (typeof conversationId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return;
  }

  const admin = createAdminClient();
  const { error } = await admin.from("conversations").update({
    automation_paused: false,
    automation_paused_at: null,
    automation_paused_by: null,
    updated_at: new Date().toISOString(),
  }).eq("id", conversationId).eq("company_id", membership.companyId).eq("is_active", true);

  if (error) {
    console.error("Conversation automation resume failed", {
      code: error.code,
      companyId: membership.companyId,
      conversationId,
    });
    return;
  }

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: "conversation.automation_resumed",
    resource_type: "conversation",
    resource_id: conversationId,
    details: {},
  });

  revalidatePath("/conversations");
}

export async function closeConversation(formData: FormData): Promise<void> {
  const conversationId = formData.get("conversation_id");
  if (typeof conversationId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership) return;
  if (!["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_conversation", {
    target_conversation_id: conversationId,
  });

  if (error) {
    console.error("Conversation close failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/conversations");
  revalidatePath("/dashboard");
  revalidatePath("/settings/audit");
}

export async function deleteClosedConversation(
  _previousState: ConversationDeleteState,
  formData: FormData
): Promise<ConversationDeleteState> {
  const conversationId = formData.get("conversation_id");
  if (typeof conversationId !== "string") return { error: "Conversación inválida." };

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) {
    return { error: "No tienes permiso para eliminar conversaciones." };
  }
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return { error: "El módulo de conversaciones no está disponible." };
  }

  const admin = createAdminClient();
  const { data: conversation } = await admin
    .from("conversations")
    .select("id, contact_id")
    .eq("id", conversationId)
    .eq("company_id", membership.companyId)
    .eq("is_active", false)
    .maybeSingle();
  if (!conversation) return { error: "La conversación no existe o todavía está activa." };

  const [{ data: messages }, { data: leads }] = await Promise.all([
    admin
      .from("messages")
      .select("id")
      .eq("conversation_id", conversationId)
      .eq("company_id", membership.companyId),
    admin
      .from("leads")
      .select("id")
      .eq("conversation_id", conversationId)
      .eq("company_id", membership.companyId),
  ]);
  const leadIds = (leads ?? []).map((lead) => lead.id);

  if (leadIds.length) {
    const { error: notificationError } = await admin
      .from("notifications")
      .delete()
      .eq("company_id", membership.companyId)
      .in("lead_id", leadIds);
    if (notificationError) return { error: "No se pudieron eliminar las notificaciones vinculadas." };
  }

  const { error: messageError } = await admin
    .from("messages")
    .delete()
    .eq("conversation_id", conversationId)
    .eq("company_id", membership.companyId);
  if (messageError) return { error: "No se pudieron eliminar los mensajes." };

  const { error: leadError } = await admin
    .from("leads")
    .delete()
    .eq("conversation_id", conversationId)
    .eq("company_id", membership.companyId);
  if (leadError) return { error: "No se pudo eliminar la oportunidad vinculada." };

  const { error: conversationError } = await admin
    .from("conversations")
    .delete()
    .eq("id", conversationId)
    .eq("company_id", membership.companyId)
    .eq("is_active", false);
  if (conversationError) return { error: "No se pudo eliminar la conversación." };

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: "conversation.deleted",
    resource_type: "conversation",
    resource_id: conversationId,
    details: {
      contact_id: conversation.contact_id,
      messages: messages?.length ?? 0,
      leads: leadIds.length,
    },
  });

  revalidatePath("/conversations");
  revalidatePath("/dashboard");
  revalidatePath("/settings/audit");
  redirect("/conversations?closed=true");
}
