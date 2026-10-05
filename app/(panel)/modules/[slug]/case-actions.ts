"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import {
  caseDocumentExtension,
  cleanCaseDocumentName,
  hasValidCaseDocumentSignature,
  isCaseDocumentMime,
  maxCaseDocumentBytes,
} from "@/lib/cases/documents";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { decryptMetaAccessToken } from "@/lib/meta/embedded-signup";
import { canManageCases } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type CaseActionState = { error?: string; success?: string };

const caseStatuses = [
  "new", "collecting", "incomplete", "ready_for_review", "in_review",
  "ready_to_submit", "submitted", "incident", "completed", "cancelled",
] as const;

const paymentRequirementKey = "comprobante_pago_sinpe";
const controlPasRequirementKey = "validacion_controlpas";
const controlPasApplicantCaption = "Su documentación fue revisada. Esta es la captura de validación en ControlPAS.";
const paymentRequestMessage = "La información y los documentos fueron revisados. Para continuar con el trámite, debe realizar el pago adelantado de ₡35.000 mediante SINPE y enviar por este medio una captura del depósito.";

const casePriorities = ["low", "normal", "high", "urgent"] as const;
const requirementStatuses = ["missing", "received", "approved", "rejected", "not_applicable"] as const;

async function authorizeCases() {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageCases(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "expedientes"))) return null;
  return membership;
}

function optionalText(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned || null;
}

export async function createCaseFile(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const applicantName = optionalText(formData.get("applicant_name"));
  const processType = optionalText(formData.get("process_type"));
  const priority = String(formData.get("priority") ?? "normal");
  if (!applicantName || !processType || !casePriorities.includes(priority as (typeof casePriorities)[number])) {
    return { error: "Solicitante, tipo de trámite y prioridad son obligatorios." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("case_files").insert({
    company_id: membership.companyId,
    applicant_name: applicantName,
    applicant_phone: optionalText(formData.get("applicant_phone")),
    process_type: processType,
    priority,
    source: "manual",
    notes: optionalText(formData.get("notes")),
  });

  if (error) return { error: "No se pudo crear el expediente." };
  revalidatePath("/modules/expedientes");
  return { success: "Expediente creado." };
}

export async function updateCaseFile(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const caseFileId = formData.get("case_file_id");
  const applicantName = optionalText(formData.get("applicant_name"));
  const applicantPhone = optionalText(formData.get("applicant_phone"));
  const processType = optionalText(formData.get("process_type"));
  const priority = String(formData.get("priority") ?? "normal");
  const notes = optionalText(formData.get("notes"));
  const dueAtValue = optionalText(formData.get("due_at"));
  if (
    typeof caseFileId !== "string" ||
    !applicantName || applicantName.length > 160 ||
    !processType || processType.length > 160 ||
    (applicantPhone?.length ?? 0) > 40 ||
    (notes?.length ?? 0) > 2000 ||
    !casePriorities.includes(priority as (typeof casePriorities)[number])
  ) {
    return { error: "Revisa el nombre, trámite, teléfono, prioridad y notas." };
  }

  let dueAt: string | null = null;
  if (dueAtValue) {
    const parsedDueAt = new Date(dueAtValue);
    if (Number.isNaN(parsedDueAt.getTime())) return { error: "La fecha límite no es válida." };
    dueAt = parsedDueAt.toISOString();
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_files")
    .update({
      applicant_name: applicantName,
      applicant_phone: applicantPhone,
      process_type: processType,
      priority,
      notes,
      due_at: dueAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", caseFileId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el expediente." };
  revalidatePath(`/modules/expedientes/cases/${caseFileId}`);
  revalidatePath("/modules/expedientes");
  return { success: "Expediente actualizado." };
}

export async function updateCaseRequirement(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const caseFileId = formData.get("case_file_id");
  const requirementId = formData.get("requirement_id");
  const status = formData.get("status");
  const reviewNote = optionalText(formData.get("review_note"));
  if (
    typeof caseFileId !== "string" ||
    typeof requirementId !== "string" ||
    typeof status !== "string" ||
    !requirementStatuses.includes(status as (typeof requirementStatuses)[number]) ||
    (reviewNote?.length ?? 0) > 500
  ) {
    return { error: "Requisito o estado inválido." };
  }

  const reviewed = status === "approved" || status === "rejected";
  const received = status === "received" || reviewed;
  const supabase = await createClient();
  if (status === "approved") {
    const { data: requirement } = await supabase
      .from("case_requirements")
      .select("requirement_key")
      .eq("id", requirementId)
      .eq("case_file_id", caseFileId)
      .eq("company_id", membership.companyId)
      .maybeSingle();
    if (!requirement) return { error: "El requisito no pertenece al expediente." };
    if (["validacion_controlpas", paymentRequirementKey].includes(requirement.requirement_key)) {
      const { count } = await supabase
        .from("case_documents")
        .select("id", { count: "exact", head: true })
        .eq("requirement_id", requirementId)
        .eq("case_file_id", caseFileId)
        .eq("company_id", membership.companyId)
        .like("mime_type", "image/%");
      if (!count) {
        return {
          error: requirement.requirement_key === "validacion_controlpas"
            ? "Sube una imagen de ControlPAS antes de aprobar la validación."
            : "Debe recibirse una imagen del depósito SINPE antes de aprobar el pago.",
        };
      }
    }
  }
  const { data, error } = await supabase
    .from("case_requirements")
    .update({
      status,
      review_note: reviewNote,
      received_at: received ? new Date().toISOString() : null,
      reviewed_at: reviewed ? new Date().toISOString() : null,
      reviewed_by: reviewed ? membership.userId : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requirementId)
    .eq("case_file_id", caseFileId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el requisito." };
  revalidatePath(`/modules/expedientes/cases/${caseFileId}`);
  return { success: "Requisito actualizado." };
}

export async function deleteCaseFile(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const caseFileId = formData.get("case_file_id");
  if (typeof caseFileId !== "string") return { error: "Expediente inválido." };

  const supabase = await createClient();
  const { data: caseFile } = await supabase
    .from("case_files")
    .select("id")
    .eq("id", caseFileId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!caseFile) return { error: "El expediente no pertenece a esta empresa." };

  const { data: documents } = await supabase
    .from("case_documents")
    .select("storage_path")
    .eq("case_file_id", caseFileId)
    .eq("company_id", membership.companyId);

  const admin = createAdminClient();
  const { error } = await admin
    .from("case_files")
    .delete()
    .eq("id", caseFileId)
    .eq("company_id", membership.companyId);
  if (error) return { error: "No se pudo eliminar el expediente." };

  const storagePaths = (documents ?? []).map((document) => document.storage_path);
  if (storagePaths.length) {
    const { error: storageError } = await admin.storage.from("case-documents").remove(storagePaths);
    if (storageError) {
      console.error("Deleted case storage cleanup failed", {
        caseFileId,
        companyId: membership.companyId,
        message: storageError.message,
      });
    }
  }

  revalidatePath("/modules/expedientes");
  redirect("/modules/expedientes");
}

export async function changeCaseFileStatus(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const caseFileId = formData.get("case_file_id");
  const status = formData.get("status");
  if (
    typeof caseFileId !== "string" ||
    typeof status !== "string" ||
    !caseStatuses.includes(status as (typeof caseStatuses)[number])
  ) {
    return { error: "Expediente o estado inválido." };
  }

  const supabase = await createClient();
  const { data: caseFile } = await supabase
    .from("case_files")
    .select("id, status, contact_id, conversation_id, applicant_phone")
    .eq("id", caseFileId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!caseFile) return { error: "El expediente no pertenece a esta empresa." };

  if (status === "ready_to_submit") {
    const { data: requirements, error: requirementsError } = await supabase
      .from("case_requirements")
      .select("requirement_key, required, status, position")
      .eq("case_file_id", caseFileId)
      .eq("company_id", membership.companyId);
    if (requirementsError) return { error: "No se pudo validar la revisión documental." };

    const pendingReview = (requirements ?? []).some((requirement) =>
      requirement.requirement_key !== paymentRequirementKey &&
      requirement.requirement_key !== controlPasRequirementKey &&
      requirement.required &&
      !["received", "approved", "not_applicable"].includes(requirement.status)
    );
    if (pendingReview) {
      return { error: "Recibe todos los requisitos obligatorios antes de marcar Para tramitar." };
    }
    const controlPasValidation = (requirements ?? []).find(
      (requirement) => requirement.requirement_key === controlPasRequirementKey
    );
    if (controlPasValidation?.status !== "approved") {
      return { error: "Aprueba la captura de validación en ControlPAS antes de tramitar." };
    }

    const lastPosition = Math.max(-1, ...(requirements ?? []).map((requirement) => requirement.position));
    const { error: paymentError } = await supabase
      .from("case_requirements")
      .upsert({
        company_id: membership.companyId,
        case_file_id: caseFileId,
        requirement_key: paymentRequirementKey,
        label: "Captura del depósito SINPE por ₡35.000",
        required: true,
        status: "missing",
        position: lastPosition + 1,
        updated_at: new Date().toISOString(),
      }, { onConflict: "company_id,case_file_id,requirement_key", ignoreDuplicates: true });
    if (paymentError) return { error: "No se pudo habilitar el comprobante de pago." };
  }

  let paymentNotice = "";
  if (status === "ready_to_submit" && caseFile.status !== "ready_to_submit") {
    const sendResult = await sendCasePaymentRequest({
      applicantPhone: caseFile.applicant_phone,
      caseFileId,
      companyId: membership.companyId,
      contactId: caseFile.contact_id,
      conversationId: caseFile.conversation_id,
    });
    if (!sendResult.ok) return { error: sendResult.message };
    paymentNotice = sendResult.message;
  }

  const { error } = await supabase.rpc("change_case_file_status", {
    target_company_id: membership.companyId,
    target_case_file_id: caseFileId,
    target_status: status,
    target_note: optionalText(formData.get("note")),
  });

  if (error) return { error: "No se pudo cambiar el estado." };
  revalidatePath("/modules/expedientes");
  revalidatePath(`/modules/expedientes/cases/${caseFileId}`);
  return { success: `Estado actualizado.${paymentNotice}` };
}

async function sendCasePaymentRequest({
  applicantPhone,
  caseFileId,
  companyId,
  contactId,
  conversationId,
}: {
  applicantPhone: string | null;
  caseFileId: string;
  companyId: string;
  contactId: string | null;
  conversationId: string | null;
}) {
  if (!applicantPhone || !contactId || !conversationId) {
    return { ok: false, message: "No se pudo enviar la captura: el expediente no tiene una conversación activa." };
  }

  const admin = createAdminClient();
  const { data: conversation } = await admin
    .from("conversations")
    .select("id, whatsapp_number_id, is_active")
    .eq("id", conversationId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!conversation?.whatsapp_number_id) {
    return { ok: false, message: "No se pudo enviar la captura: la conversación no tiene un canal de WhatsApp." };
  }

  let deliveryConversationId = conversation.id;
  if (!conversation.is_active) {
    const { data: activeConversation } = await admin
      .from("conversations")
      .select("id")
      .eq("company_id", companyId)
      .eq("contact_id", contactId)
      .eq("whatsapp_number_id", conversation.whatsapp_number_id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeConversation) deliveryConversationId = activeConversation.id;
  }

  const { data: whatsappNumber } = await admin
    .from("whatsapp_numbers")
    .select("phone_number_id, waba_id, active, mode")
    .eq("id", conversation.whatsapp_number_id)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!whatsappNumber?.active || whatsappNumber.mode !== "commercial" || !whatsappNumber.waba_id) {
    return { ok: false, message: "No se pudo enviar la captura: el canal de WhatsApp no está disponible." };
  }

  const { data: integration } = await admin
    .from("whatsapp_business_integrations")
    .select("token_ciphertext, token_iv, token_auth_tag, token_expires_at")
    .eq("company_id", companyId)
    .eq("waba_id", whatsappNumber.waba_id)
    .eq("active", true)
    .maybeSingle();
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!integration || !encryptionKey) {
    return { ok: false, message: "No se pudo enviar la captura: la credencial de WhatsApp no está disponible." };
  }

  try {
    const accessToken = decryptMetaAccessToken({
      ciphertext: integration.token_ciphertext,
      iv: integration.token_iv,
      authTag: integration.token_auth_tag,
    }, encryptionKey);
    const { data: controlPasRequirement } = await admin
      .from("case_requirements")
      .select("id")
      .eq("case_file_id", caseFileId)
      .eq("company_id", companyId)
      .eq("requirement_key", controlPasRequirementKey)
      .eq("status", "approved")
      .maybeSingle();
    if (!controlPasRequirement) {
      return { ok: false, message: "La captura de ControlPAS debe estar aprobada antes de enviarla." };
    }

    const { data: controlPasDocument } = await admin
      .from("case_documents")
      .select("file_name, storage_path, mime_type")
      .eq("case_file_id", caseFileId)
      .eq("company_id", companyId)
      .eq("requirement_id", controlPasRequirement.id)
      .like("mime_type", "image/%")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!controlPasDocument) {
      return { ok: false, message: "No se encontró la imagen aprobada de ControlPAS." };
    }

    const { data: controlPasImage, error: downloadError } = await admin.storage
      .from("case-documents")
      .download(controlPasDocument.storage_path);
    if (downloadError || !controlPasImage) {
      return { ok: false, message: "No se pudo abrir la captura aprobada de ControlPAS." };
    }

    const mediaForm = new FormData();
    mediaForm.set("messaging_product", "whatsapp");
    mediaForm.set("type", controlPasDocument.mime_type);
    mediaForm.set("file", controlPasImage, controlPasDocument.file_name);
    const mediaResponse = await fetch(
      `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${whatsappNumber.phone_number_id}/media`,
      { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: mediaForm }
    );
    const mediaResult = await mediaResponse.json() as { id?: string; error?: { message?: string } };
    if (!mediaResponse.ok || !mediaResult.id) {
      console.error("ControlPAS media upload failed", { companyId, conversationId: deliveryConversationId, status: mediaResponse.status, message: mediaResult.error?.message });
      return { ok: false, message: "WhatsApp rechazó la carga de la captura de ControlPAS." };
    }

    const imageResponse = await fetch(
      `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${whatsappNumber.phone_number_id}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: applicantPhone,
          type: "image",
          image: { id: mediaResult.id, caption: controlPasApplicantCaption },
        }),
      }
    );
    const imageResult = await imageResponse.json() as { messages?: Array<{ id?: string }>; error?: { message?: string } };
    const imageMessageId = imageResult.messages?.[0]?.id;
    if (!imageResponse.ok || !imageMessageId) {
      console.error("ControlPAS image send failed", { companyId, conversationId: deliveryConversationId, status: imageResponse.status, message: imageResult.error?.message });
      return { ok: false, message: "WhatsApp rechazó el envío de la captura de ControlPAS." };
    }

    await admin.from("messages").upsert({
      company_id: companyId,
      contact_id: contactId,
      conversation_id: deliveryConversationId,
      whatsapp_message_id: imageMessageId,
      phone_number: applicantPhone,
      message_type: "image",
      message_text: controlPasApplicantCaption,
      direction: "outbound",
      status: "sent",
      raw_payload: imageResult,
    }, { onConflict: "whatsapp_message_id" });

    const paymentResponse = await fetch(
      `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${whatsappNumber.phone_number_id}/messages`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: applicantPhone,
          type: "text",
          text: { preview_url: false, body: paymentRequestMessage },
        }),
      }
    );
    const paymentResult = await paymentResponse.json() as { messages?: Array<{ id?: string }>; error?: { message?: string } };
    const paymentMessageId = paymentResult.messages?.[0]?.id;
    if (!paymentResponse.ok || !paymentMessageId) {
      console.error("Case payment request failed", { companyId, conversationId: deliveryConversationId, status: paymentResponse.status, message: paymentResult.error?.message });
      return { ok: false, message: "La captura se envió, pero WhatsApp rechazó el mensaje de cobro. Intenta tramitar nuevamente." };
    }

    await admin.from("messages").upsert({
      company_id: companyId,
      contact_id: contactId,
      conversation_id: deliveryConversationId,
      whatsapp_message_id: paymentMessageId,
      phone_number: applicantPhone,
      message_type: "text",
      message_text: paymentRequestMessage,
      direction: "outbound",
      status: "sent",
      raw_payload: paymentResult,
    }, { onConflict: "whatsapp_message_id" });
    const now = new Date().toISOString();
    await admin.from("conversations").update({
      status: "open",
      is_active: true,
      closed_at: null,
      last_message_at: now,
      updated_at: now,
    }).eq("id", deliveryConversationId).eq("company_id", companyId);
    await admin.from("case_files").update({
      conversation_id: deliveryConversationId,
      updated_at: now,
    }).eq("id", caseFileId).eq("company_id", companyId);
    return { ok: true, message: " Captura de ControlPAS y solicitud de depósito enviadas por WhatsApp." };
  } catch (sendError) {
    console.error("Case payment request unavailable", {
      companyId,
      conversationId: deliveryConversationId,
      message: sendError instanceof Error ? sendError.message : "unknown",
    });
    return { ok: false, message: "No fue posible enviar la captura y el mensaje de cobro por WhatsApp." };
  }
}

export async function uploadCaseDocument(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const caseFileId = formData.get("case_file_id");
  const file = formData.get("file");
  const requirementId = optionalText(formData.get("requirement_id"));
  if (
    typeof caseFileId !== "string" ||
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > maxCaseDocumentBytes ||
    !isCaseDocumentMime(file.type) ||
    !(await hasValidCaseDocumentSignature(file))
  ) {
    return { error: "Usa un PDF, JPG, PNG o WEBP válido de hasta 10 MB." };
  }

  const supabase = await createClient();
  const { data: caseFile } = await supabase
    .from("case_files")
    .select("id")
    .eq("id", caseFileId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!caseFile) return { error: "El expediente no pertenece a esta empresa." };

  let requirement: { id: string; requirement_key: string } | null = null;
  if (requirementId) {
    const { data } = await supabase
      .from("case_requirements")
      .select("id, requirement_key")
      .eq("id", requirementId)
      .eq("case_file_id", caseFileId)
      .eq("company_id", membership.companyId)
      .maybeSingle();
    if (!data) return { error: "El requisito seleccionado no pertenece al expediente." };
    requirement = data;
    if (requirement.requirement_key === "validacion_controlpas" && !file.type.startsWith("image/")) {
      return { error: "La validación de ControlPAS debe subirse como imagen." };
    }
  }

  const storagePath = `${membership.companyId}/${caseFileId}/${crypto.randomUUID()}.${caseDocumentExtension(file.type)}`;
  const { error: uploadError } = await supabase.storage
    .from("case-documents")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: "No se pudo almacenar el documento." };

  const { error: metadataError } = await supabase.from("case_documents").insert({
    company_id: membership.companyId,
    case_file_id: caseFileId,
    file_name: cleanCaseDocumentName(file.name),
    storage_path: storagePath,
    requirement_id: requirement?.id ?? null,
    mime_type: file.type,
    size_bytes: file.size,
    source: "manual",
    uploaded_by: membership.userId,
  });

  if (metadataError) {
    await supabase.storage.from("case-documents").remove([storagePath]);
    return { error: "No se pudo registrar el documento." };
  }

  if (requirement) {
    const { error: requirementError } = await supabase
      .from("case_requirements")
      .update({
        status: "received",
        received_at: new Date().toISOString(),
        reviewed_at: null,
        reviewed_by: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", requirement.id)
      .eq("case_file_id", caseFileId)
      .eq("company_id", membership.companyId);
    if (requirementError) return { error: "El archivo se guardó, pero no se pudo actualizar el requisito." };
  }

  revalidatePath(`/modules/expedientes/cases/${caseFileId}`);
  return { success: "Documento agregado." };
}

export async function deleteCaseDocument(
  _previousState: CaseActionState,
  formData: FormData
): Promise<CaseActionState> {
  const membership = await authorizeCases();
  if (!membership) return { error: "No tienes permiso para gestionar expedientes." };

  const documentId = formData.get("document_id");
  if (typeof documentId !== "string") return { error: "Documento inválido." };

  const supabase = await createClient();
  const { data: document } = await supabase
    .from("case_documents")
    .select("id, case_file_id, requirement_id, storage_path")
    .eq("id", documentId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!document) return { error: "El documento no existe." };

  const { error: storageError } = await supabase.storage
    .from("case-documents")
    .remove([document.storage_path]);
  if (storageError) return { error: "No se pudo eliminar el archivo." };

  const { error: metadataError } = await supabase
    .from("case_documents")
    .delete()
    .eq("id", document.id)
    .eq("company_id", membership.companyId);
  if (metadataError) return { error: "No se pudo eliminar el registro." };

  if (document.requirement_id) {
    const { count } = await supabase
      .from("case_documents")
      .select("id", { count: "exact", head: true })
      .eq("requirement_id", document.requirement_id)
      .eq("company_id", membership.companyId);
    if (count === 0) {
      await supabase
        .from("case_requirements")
        .update({ status: "missing", received_at: null, updated_at: new Date().toISOString() })
        .eq("id", document.requirement_id)
        .eq("case_file_id", document.case_file_id)
        .eq("company_id", membership.companyId);
    }
  }

  revalidatePath(`/modules/expedientes/cases/${document.case_file_id}`);
  return { success: "Documento eliminado." };
}