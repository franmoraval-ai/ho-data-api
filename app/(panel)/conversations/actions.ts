"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { getWhatsAppCaseRequirements, whatsappCaseProcessTypes, type WhatsAppCaseProcessType } from "@/lib/cases/whatsapp-intake";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { decryptMetaAccessToken } from "@/lib/meta/embedded-signup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ConversationReplyState = { error?: string; success?: string };
export type ConversationDeleteState = { error?: string };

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
  if (typeof conversationId !== "string" || typeof messageText !== "string") {
    return { error: "Datos de respuesta inválidos." };
  }

  const text = messageText.trim();
  if (!text || text.length > 4096) {
    return { error: "Escribe una respuesta de hasta 4096 caracteres." };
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
  let sendResponse: Response;
  try {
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
          type: "text",
          text: { preview_url: false, body: text },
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
    message_type: "text",
    message_text: text,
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
  return { success: "Respuesta enviada." };
}



export async function createCaseFromConversation(formData: FormData): Promise<void> {
  const conversationId = formData.get("conversation_id");
  const processType = formData.get("process_type");
  if (
    typeof conversationId !== "string" ||
    typeof processType !== "string" ||
    !whatsappCaseProcessTypes.includes(processType as WhatsAppCaseProcessType)
  ) {
    return;
  }

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return;
  }

  const admin = createAdminClient();
  const { data: conversation } = await admin
    .from("conversations")
    .select("id, contact_id")
    .eq("id", conversationId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!conversation) return;

  const { data: existing } = await admin
    .from("case_files")
    .select("id")
    .eq("company_id", membership.companyId)
    .eq("conversation_id", conversation.id)
    .not("status", "in", '("completed","cancelled")')
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing?.id) {
    redirect(`/modules/expedientes/cases/${existing.id}`);
  }

  const { data: contact } = await admin
    .from("contacts")
    .select("name, phone_number")
    .eq("id", conversation.contact_id)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!contact) return;

  const { data: created, error: creationError } = await admin
    .from("case_files")
    .insert({
      company_id: membership.companyId,
      contact_id: conversation.contact_id,
      conversation_id: conversation.id,
      applicant_name: contact.name?.trim() || contact.phone_number || "Contacto de WhatsApp",
      applicant_phone: contact.phone_number,
      process_type: processType,
      status: "collecting",
      source: "whatsapp",
      metadata: {
        created_manually_from_conversation: true,
        created_by: membership.userId,
      },
    })
    .select("id")
    .single();
  if (creationError || !created?.id) {
    console.error("Manual case creation failed", {
      code: creationError?.code,
      companyId: membership.companyId,
      conversationId,
    });
    return;
  }

  const requirements = getWhatsAppCaseRequirements(processType as WhatsAppCaseProcessType)
    .map((requirement, position) => ({
      company_id: membership.companyId,
      case_file_id: created.id,
      requirement_key: requirement.key,
      label: requirement.label,
      required: requirement.required,
      status: "missing",
      position,
    }));
  if (requirements.length) {
    const { error: requirementsError } = await admin
      .from("case_requirements")
      .upsert(requirements, { onConflict: "company_id,case_file_id,requirement_key" });
    if (requirementsError) {
      console.error("Manual case requirement seed failed", {
        code: requirementsError.code,
        companyId: membership.companyId,
        caseFileId: created.id,
      });
    }
  }

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: "case.created_from_conversation",
    resource_type: "case_file",
    resource_id: created.id,
    details: { conversation_id: conversation.id, process_type: processType },
  });

  revalidatePath("/conversations");
  revalidatePath("/modules/expedientes");
  redirect(`/modules/expedientes/cases/${created.id}`);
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