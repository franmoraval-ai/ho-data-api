"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageRecruitment } from "@/lib/permissions";
import { isRecruitmentJobAcceptingApplications } from "@/lib/recruitment/job-status";
import { createAdminClient } from "@/lib/supabase/admin";
import { processRecruitmentDocumentRequests } from "@/lib/recruitment/document-request-outbox";
import { sendRecruitmentInterviewNotification } from "@/lib/recruitment/interview-notification";
import { hasRecruitmentStageNotification, sendRecruitmentStageNotification } from "@/lib/recruitment/stage-notification";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { classifyRecruitmentDocument } from "@/lib/recruitment/document-classification";
import { storeRecruitmentWhatsAppDocument } from "@/lib/recruitment/whatsapp-documents";
import { createClient } from "@/lib/supabase/server";

export type RecruitmentActionState = { error?: string; success?: string };
const recruitmentPath = "/modules/recruitment";
const canonicalStageTransitions: Record<string, string[]> = {
  new: ["profile_incomplete", "screening", "rejected", "withdrawn"],
  profile_incomplete: ["screening", "rejected", "withdrawn"],
  screening: ["profile_incomplete", "qualified", "rejected", "withdrawn"],
  qualified: ["interview_pending", "interview_scheduled", "rejected", "withdrawn"],
  interview_pending: ["interview_scheduled", "rejected", "withdrawn"],
  interview_scheduled: ["interview_pending", "interviewed", "rejected", "withdrawn"],
  interviewed: ["offer", "rejected", "withdrawn"],
  offer: ["hired", "rejected", "withdrawn"],
  hired: [], rejected: [], withdrawn: [],
};

function findWhatsAppPayload(value: unknown, messageId: string): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  if (!Array.isArray(value) && (value as Record<string, unknown>).id === messageId) return value as Record<string, unknown>;
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    const found = findWhatsAppPayload(child, messageId);
    if (found) return found;
  }
  return null;
}

function historicRecruitmentMediaId(message: { whatsapp_message_id: string | null; message_type: string | null; raw_payload: unknown }) {
  if (!message.whatsapp_message_id || !message.message_type) return null;
  const stored = findWhatsAppPayload(message.raw_payload, message.whatsapp_message_id);
  const media = stored?.[message.message_type];
  if (!media || typeof media !== "object" || Array.isArray(media)) return null;
  return typeof (media as Record<string, unknown>).id === "string" ? (media as Record<string, unknown>).id as string : null;
}

export async function analyzeRecruitmentConversationDocuments(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  if (!applicationId) return { error: "La postulación no es válida." };
  const admin = createAdminClient();
  const { data: application } = await admin.from("recruitment_job_applications")
    .select("candidate_id").eq("id", applicationId).eq("company_id", membership.companyId).maybeSingle();
  if (!application) return { error: "No se encontró la postulación." };
  const [{ data: session }, { data: candidate }] = await Promise.all([
    admin.from("recruitment_whatsapp_sessions").select("conversation_id")
      .eq("application_id", applicationId).eq("company_id", membership.companyId)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    admin.from("recruitment_candidate_profiles").select("whatsapp_conversation_id")
      .eq("id", application.candidate_id).eq("company_id", membership.companyId).maybeSingle(),
  ]);
  const conversationId = session?.conversation_id ?? candidate?.whatsapp_conversation_id;
  if (!conversationId) return { error: "El expediente no tiene una conversación de WhatsApp vinculada." };
  const [{ data: conversation }, { data: mediaMessages }] = await Promise.all([
    admin.from("conversations").select("whatsapp_number_id").eq("id", conversationId)
      .eq("company_id", membership.companyId).maybeSingle(),
    admin.from("messages").select("whatsapp_message_id,message_type,media_id,media_filename,message_text,raw_payload")
      .eq("conversation_id", conversationId).eq("company_id", membership.companyId)
      .eq("direction", "inbound").in("message_type", ["image", "document"]).order("created_at"),
  ]);
  if (!conversation?.whatsapp_number_id || !mediaMessages?.length) return { error: "No hay archivos de WhatsApp para analizar." };
  const { data: channel } = await admin.from("whatsapp_numbers").select("waba_id")
    .eq("id", conversation.whatsapp_number_id).eq("company_id", membership.companyId).maybeSingle();
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!channel?.waba_id || !supabaseUrl || !secret || !encryptionKey) return { error: "La integración de WhatsApp no está disponible." };
  const headers = { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  const accessToken = await getMetaIntegrationAccessToken({ companyId: membership.companyId, encryptionKey, headers, supabaseUrl, wabaId: channel.waba_id });
  if (!accessToken) return { error: "No se pudo acceder a los archivos de WhatsApp." };
  const results = { imported: 0, reclassified: 0, existing: 0, failed: 0, unavailable: 0 };
  for (const message of mediaMessages) {
    const mediaId = message.media_id ?? historicRecruitmentMediaId(message);
    if (!message.whatsapp_message_id) { results.unavailable += 1; continue; }
    try {
      const result = await storeRecruitmentWhatsAppDocument({
        accessToken, apiVersion: process.env.WHATSAPP_API_VERSION ?? "v26.0",
        applicationId, candidateId: application.candidate_id, companyId: membership.companyId,
        documentKind: classifyRecruitmentDocument([message.media_filename, message.message_text].filter(Boolean).join(" ")),
        fileName: message.media_filename ?? undefined, headers, mediaId: mediaId ?? "stored-document",
        requirementId: null, supabaseUrl, whatsappMessageId: message.whatsapp_message_id,
      });
      results[result] += 1;
    } catch (error) {
      results.failed += 1;
      console.warn("Historic recruitment media analysis failed", { applicationId, messageId: message.whatsapp_message_id, message: error instanceof Error ? error.message : "unknown" });
    }
  }
  revalidatePath(recruitmentPath);
  const completed = results.imported + results.reclassified;
  if (!completed && results.failed + results.unavailable > 0) {
    return { error: `No se pudo analizar ningún archivo (${results.failed + results.unavailable} no disponibles o con error).` };
  }
  const summary = [
    completed ? `${results.imported} nuevo(s), ${results.reclassified} reclasificado(s)` : null,
    results.existing ? `${results.existing} ya revisado(s)` : null,
    results.failed + results.unavailable ? `${results.failed + results.unavailable} con error` : null,
  ].filter(Boolean).join("; ");
  return { success: `Análisis terminado: ${summary}.` };
}

export async function assignConversationRecruitmentDocument(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const messageId = requiredText(formData, "message_id");
  const requirementId = requiredText(formData, "requirement_id");
  if (!applicationId || !messageId || !requirementId) return { error: "Selecciona el tipo correcto del documento." };

  const admin = createAdminClient();
  const [{ data: application }, { data: requirement }, { data: message }] = await Promise.all([
    admin.from("recruitment_job_applications").select("candidate_id").eq("id", applicationId)
      .eq("company_id", membership.companyId).maybeSingle(),
    admin.from("recruitment_document_requirements").select("document_kind").eq("id", requirementId)
      .eq("application_id", applicationId).eq("company_id", membership.companyId).maybeSingle(),
    admin.from("messages").select("conversation_id,whatsapp_message_id,message_type,media_id,media_filename,raw_payload")
      .eq("id", messageId).eq("company_id", membership.companyId).eq("direction", "inbound").maybeSingle(),
  ]);
  if (!application || !requirement || !message?.conversation_id || !message.whatsapp_message_id) {
    return { error: "No se encontró la imagen o ya no está vinculada a esta postulación." };
  }
  if (!['image', 'document'].includes(message.message_type ?? "")) return { error: "El mensaje seleccionado no es un archivo válido." };
  const mediaId = message.media_id ?? historicRecruitmentMediaId(message);
  if (!mediaId) return { error: "WhatsApp ya no conserva este archivo. Descárgalo y súbelo manualmente." };

  const { data: conversation } = await admin.from("conversations").select("whatsapp_number_id")
    .eq("id", message.conversation_id).eq("company_id", membership.companyId).maybeSingle();
  const { data: channel } = conversation?.whatsapp_number_id ? await admin.from("whatsapp_numbers").select("waba_id")
    .eq("id", conversation.whatsapp_number_id).eq("company_id", membership.companyId).maybeSingle() : { data: null };
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!channel?.waba_id || !supabaseUrl || !secret || !encryptionKey) return { error: "La integración de WhatsApp no está disponible." };
  const headers = { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };
  const accessToken = await getMetaIntegrationAccessToken({ companyId: membership.companyId, encryptionKey, headers, supabaseUrl, wabaId: channel.waba_id });
  if (!accessToken) return { error: "No se pudo acceder al archivo de WhatsApp." };

  try {
    await storeRecruitmentWhatsAppDocument({
      accessToken, apiVersion: process.env.WHATSAPP_API_VERSION ?? "v26.0",
      applicationId, candidateId: application.candidate_id, companyId: membership.companyId,
      documentKind: requirement.document_kind, fileName: message.media_filename ?? undefined,
      headers, mediaId, requirementId, supabaseUrl, whatsappMessageId: message.whatsapp_message_id,
    });
  } catch (error) {
    console.warn("Manual conversation document assignment failed", {
      applicationId, messageId, message: error instanceof Error ? error.message : "unknown",
    });
    return { error: "No se pudo guardar el archivo. Puede haber vencido en WhatsApp." };
  }
  revalidatePath(recruitmentPath);
  return { success: "Documento asignado y requisito actualizado." };
}

async function authorizeRecruitment() {
  const membership = await getCurrentMembership();
  if (!membership || !canManageRecruitment(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "reclutamiento"))) return null;
  return membership;
}

export async function assignRecruitmentApplication(_previousState: RecruitmentActionState, formData: FormData): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const assigneeId = optionalText(formData, "assigned_to");
  if (!applicationId) return { error: "No se encontró la postulación." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_recruitment_application", {
    target_company_id: membership.companyId, target_application_id: applicationId, target_assignee_id: assigneeId,
  });
  if (error) return { error: "No se pudo asignar el expediente. Verifica que la persona siga activa." };
  revalidatePath(recruitmentPath);
  return { success: assigneeId ? "Expediente asignado." : "Expediente sin asignar." };
}

export async function createRecruitmentJob(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const title = requiredText(formData, "title");
  if (!title) return { error: "El nombre de la vacante es obligatorio." };
  const openingsCount = Number(requiredText(formData, "openings_count") ?? "1");
  if (!Number.isInteger(openingsCount) || openingsCount < 1 || openingsCount > 999) {
    return { error: "La cantidad de plazas debe estar entre 1 y 999." };
  }
  const closesOn = optionalText(formData, "closes_on");
  const closesAt = closesOn ? new Date(`${closesOn}T23:59:59.999-06:00`) : null;
  if (closesAt && (Number.isNaN(closesAt.getTime()) || closesAt <= new Date())) {
    return { error: "La fecha límite debe ser válida y no puede estar vencida." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("recruitment_job_openings").insert({
    company_id: membership.companyId,
    title,
    department: optionalText(formData, "department"),
    location: optionalText(formData, "location"),
    employment_type: requiredText(formData, "employment_type") ?? "full_time",
    description: optionalText(formData, "description"),
    requirements: optionalText(formData, "requirements"),
    openings_count: openingsCount,
    status: "published",
    published_at: new Date().toISOString(),
    closes_at: closesAt?.toISOString() ?? null,
    created_by: membership.userId,
  });
  if (error) return { error: "No se pudo crear la vacante." };
  revalidatePath(recruitmentPath);
  return { success: "Vacante publicada." };
}

export async function changeRecruitmentJobStatus(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();

  const jobId = requiredText(formData, "job_id");
  const nextStatus = requiredText(formData, "status");
  if (!jobId || (nextStatus !== "closed" && nextStatus !== "published")) {
    return { error: "Vacante o estado inválido." };
  }

  const supabase = await createClient();
  const { data: job, error: lookupError } = await supabase
    .from("recruitment_job_openings")
    .select("status, closes_at")
    .eq("company_id", membership.companyId)
    .eq("id", jobId)
    .maybeSingle();
  if (lookupError || !job) return { error: "No se encontró la vacante en esta empresa." };
  if (nextStatus === "published" && job.status !== "closed") {
    return { error: "Solo las vacantes cerradas pueden reabrirse desde esta opción." };
  }
  if (nextStatus === "closed" && job.status === "closed") {
    return { error: "La vacante ya está cerrada." };
  }

  // Al reabrir una vacante vencida, quitamos la fecha límite anterior.
  // La vacante conserva sus postulaciones, contrataciones y documentos.
  const deadlineExpired = job.closes_at && Date.parse(job.closes_at) <= Date.now();
  const changes = {
    status: nextStatus,
    updated_at: new Date().toISOString(),
    ...(nextStatus === "published" && deadlineExpired ? { closes_at: null } : {}),
  };
  const { data: updated, error } = await supabase
    .from("recruitment_job_openings")
    .update(changes)
    .eq("company_id", membership.companyId)
    .eq("id", jobId)
    .eq("status", job.status)
    .select("id")
    .maybeSingle();
  if (error || !updated) return { error: "No se pudo actualizar la vacante. Actualizá la página e intentá de nuevo." };

  revalidatePath(recruitmentPath);
  return {
    success: nextStatus === "closed"
      ? "Vacante cerrada. Se conserva el historial de postulaciones y contrataciones."
      : "Vacante reabierta y disponible para postulaciones.",
  };
}

export async function createCandidateApplication(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const jobId = requiredText(formData, "job_id");
  const firstName = requiredText(formData, "first_name");
  if (!jobId || !firstName) return { error: "Vacante y nombre son obligatorios." };

  const supabase = await createClient();
  const { data: job, error: jobError } = await supabase
    .from("recruitment_job_openings")
    .select("status, closes_at")
    .eq("company_id", membership.companyId)
    .eq("id", jobId)
    .maybeSingle();
  if (jobError || !job || !isRecruitmentJobAcceptingApplications(job)) {
    return { error: "La vacante está cerrada, pausada o fuera de su fecha límite." };
  }
  const { error } = await supabase.rpc("create_recruitment_candidate_application", {
    target_company_id: membership.companyId,
    target_job_id: jobId,
    target_first_name: firstName,
    target_last_name: optionalText(formData, "last_name"),
    target_identification: optionalText(formData, "identification"),
    target_phone: optionalText(formData, "phone"),
    target_email: optionalText(formData, "email"),
    target_province: optionalText(formData, "province"),
    target_experience_summary: optionalText(formData, "experience_summary"),
    target_availability: optionalText(formData, "availability"),
    target_source: requiredText(formData, "source") ?? "manual",
  });
  if (error?.message.includes("recruitment_candidate_company_identification_key")) {
    return { error: "Ya existe una persona candidata con esa identificación." };
  }
  if (error) return { error: "No se pudo registrar la postulación." };
  revalidatePath(recruitmentPath);
  return { success: "Postulación creada." };
}

export async function updateRecruitmentCandidateName(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const candidateId = requiredText(formData, "candidate_id");
  const firstName = requiredText(formData, "first_name");
  const lastName = optionalText(formData, "last_name");
  if (!candidateId || !firstName) return { error: "El nombre es obligatorio." };
  if (firstName.length > 80 || (lastName?.length ?? 0) > 120) {
    return { error: "El nombre o los apellidos son demasiado largos." };
  }
  if (/\d/.test(firstName) || (lastName && /\d/.test(lastName))) {
    return { error: "El nombre y los apellidos no deben contener números." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("recruitment_candidate_profiles")
    .update({
      first_name: firstName,
      last_name: lastName,
      updated_at: new Date().toISOString(),
    })
    .eq("id", candidateId)
    .eq("company_id", membership.companyId);
  if (error) return { error: "No se pudo actualizar el nombre del postulante." };

  revalidatePath(recruitmentPath);
  return { success: "Nombre del postulante actualizado." };
}

export async function classifyRecruitmentCandidateDocument(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const documentId = requiredText(formData, "document_id");
  const requirementId = requiredText(formData, "requirement_id");
  if (!documentId || !requirementId) return { error: "Selecciona el tipo correcto del documento." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("classify_recruitment_candidate_document", {
    target_company_id: membership.companyId,
    target_document_id: documentId,
    target_requirement_id: requirementId,
  });
  if (error) return { error: "No se pudo clasificar el documento." };
  revalidatePath(recruitmentPath);
  return { success: "Documento clasificado y requisito actualizado." };
}

export async function deleteRecruitmentJob(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const jobId = requiredText(formData, "job_id");
  if (!jobId) return { error: "La vacante es inválida." };

  const supabase = await createClient();
  const { data: applications } = await supabase.from("recruitment_job_applications")
    .select("id").eq("company_id", membership.companyId).eq("job_id", jobId);
  const applicationIds = (applications ?? []).map((application) => application.id);
  if (applicationIds.length) {
    const { count } = await supabase.from("employee_profiles").select("id", { count: "exact", head: true })
      .eq("company_id", membership.companyId).in("application_id", applicationIds);
    if (count) return { error: "No se puede eliminar una vacante vinculada a personal contratado." };
  }
  const cleanupError = await removeRecruitmentDocuments(membership.companyId, { applicationIds });
  if (cleanupError) return { error: cleanupError };
  const { error } = await supabase.rpc("delete_recruitment_job", {
    target_company_id: membership.companyId,
    target_job_id: jobId,
  });
  if (error) return { error: "No se pudo eliminar la vacante." };
  revalidatePath(recruitmentPath);
  return { success: "Vacante eliminada definitivamente." };
}

export async function deleteRecruitmentCandidate(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const candidateId = requiredText(formData, "candidate_id");
  if (!candidateId) return { error: "El postulante es inválido." };

  const supabase = await createClient();
  const { count } = await supabase.from("employee_profiles").select("id", { count: "exact", head: true })
    .eq("company_id", membership.companyId).eq("candidate_id", candidateId);
  if (count) return { error: "No se puede eliminar un postulante que ya forma parte del personal." };
  const cleanupError = await removeRecruitmentDocuments(membership.companyId, { candidateId });
  if (cleanupError) return { error: cleanupError };
  const { error } = await supabase.rpc("delete_recruitment_candidate", {
    target_company_id: membership.companyId,
    target_candidate_id: candidateId,
  });
  if (error) return { error: "No se pudo eliminar el postulante." };
  revalidatePath(recruitmentPath);
  return { success: "Postulante eliminado definitivamente." };
}

export async function changeApplicationStage(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const stageId = requiredText(formData, "stage_id");
  if (!applicationId || !stageId) return { error: "Postulación o etapa inválida." };

  const supabase = await createClient();
  const [{ data: applicationBefore }, { data: stage }] = await Promise.all([
    supabase.from("recruitment_job_applications")
      .select("document_request_sent_at, stage_id")
      .eq("id", applicationId).eq("company_id", membership.companyId).maybeSingle(),
    supabase.from("recruitment_stage_definitions")
      .select("stage_key").eq("id", stageId).eq("company_id", membership.companyId).maybeSingle(),
  ]);
  if (!applicationBefore || !stage) return { error: "Postulación o etapa inválida." };
  const { data: currentStage } = await supabase.from("recruitment_stage_definitions")
    .select("stage_key").eq("id", applicationBefore.stage_id).eq("company_id", membership.companyId).maybeSingle();
  if (!currentStage) return { error: "No se encontró la etapa actual." };
  if (currentStage.stage_key !== stage.stage_key && canonicalStageTransitions[currentStage.stage_key] && canonicalStageTransitions[stage.stage_key] &&
      !canonicalStageTransitions[currentStage.stage_key].includes(stage.stage_key)) {
    return { error: "Ese salto de etapa no está permitido. Avanza por la siguiente etapa del proceso." };
  }
  const stageNote = optionalText(formData, "note");
  const hireDate = optionalText(formData, "hire_date");
  if (["rejected", "withdrawn"].includes(stage.stage_key) && !stageNote) return { error: "Indica el motivo del descarte o retiro." };
  if (stage.stage_key === "hired" && !hireDate) return { error: "Indica la fecha de ingreso antes de contratar." };

  let scheduledInterview: { id: string; scheduled_at: string; duration_minutes: number; location: string | null } | null = null;
  if (stage.stage_key === "interview_scheduled") {
    const { data } = await supabase
      .from("recruitment_interviews")
      .select("id, scheduled_at, duration_minutes, location")
      .eq("application_id", applicationId)
      .eq("company_id", membership.companyId)
      .eq("status", "scheduled")
      .gte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!data) {
      return { error: "Primero programa una cita futura con fecha y hora; después podrás cambiar a Entrevista programada." };
    }
    scheduledInterview = data;
  }

  const { error } = await supabase.rpc("change_recruitment_application_stage", {
    target_company_id: membership.companyId,
    target_application_id: applicationId,
    target_stage_id: stageId,
    target_note: stageNote,
    target_hire_date: hireDate,
  });
  if (error) return { error: "No se pudo cambiar la etapa." };
  let documentsQueued = false;
  let documentsAlreadyComplete = false;
  let documentsAwaitingReview = false;
  if (stage && ["profile_incomplete", "screening"].includes(stage.stage_key)) {
    const { error: requirementError } = await supabase.rpc(
      "request_recruitment_documents",
      { target_company_id: membership.companyId, target_application_id: applicationId }
    );
    if (requirementError) return { error: "Etapa actualizada, pero no se pudo crear el checklist documental." };
    const { count: pendingDocumentCount, error: pendingCountError } = await supabase
      .from("recruitment_document_requirements")
      .select("id", { count: "exact", head: true })
      .eq("company_id", membership.companyId)
      .eq("application_id", applicationId)
      .eq("status", "pending");
    if (pendingCountError) return { error: "Etapa actualizada, pero no se pudo verificar la documentación pendiente." };
    documentsAlreadyComplete = (pendingDocumentCount ?? 0) === 0;
    const { count: receivedFileCount, error: receivedFileError } = await supabase
      .from("recruitment_candidate_documents")
      .select("id", { count: "exact", head: true })
      .eq("company_id", membership.companyId)
      .eq("application_id", applicationId);
    if (receivedFileError) return { error: "Etapa actualizada, pero no se pudieron verificar los archivos recibidos." };
    documentsAwaitingReview = !documentsAlreadyComplete && (receivedFileCount ?? 0) > 0;
    if (!applicationBefore?.document_request_sent_at && !documentsAlreadyComplete && !documentsAwaitingReview) {
      const { error: enqueueError } = await supabase.rpc("enqueue_recruitment_document_request", {
        target_company_id: membership.companyId,
        target_application_id: applicationId,
      });
      documentsQueued = !enqueueError;
      if (documentsQueued) {
        try {
          const delivery = await processRecruitmentDocumentRequests(1);
          documentsQueued = delivery.processed > 0 || delivery.claimed === 0;
        } catch (deliveryError) {
          console.error("Immediate recruitment document request failed", {
            companyId: membership.companyId,
            applicationId,
            message: deliveryError instanceof Error ? deliveryError.message : "unknown",
          });
        }
      }
    }
  }
  let interviewNotified = false;
  if (stage.stage_key === "interview_scheduled" && applicationBefore.stage_id !== stageId && scheduledInterview) {
    try {
      await sendRecruitmentInterviewNotification({
        applicationId,
        companyId: membership.companyId,
        interviewId: scheduledInterview.id,
        durationMinutes: scheduledInterview.duration_minutes,
        location: scheduledInterview.location,
        scheduledAt: scheduledInterview.scheduled_at,
      });
      interviewNotified = true;
    } catch (notificationError) {
      console.error("Interview WhatsApp notification failed", {
        applicationId,
        companyId: membership.companyId,
        message: notificationError instanceof Error ? notificationError.message : "unknown",
      });
      return { error: "Etapa actualizada, pero no se pudo enviar la cita por WhatsApp. Revisa el canal e inténtalo nuevamente." };
    }
  }
  revalidatePath(recruitmentPath);
  if (stage && ["profile_incomplete", "screening"].includes(stage.stage_key) &&
      !applicationBefore?.document_request_sent_at && !documentsAlreadyComplete && !documentsAwaitingReview && !documentsQueued) {
    return { error: "Etapa actualizada y checklist creado, pero no se pudo programar la solicitud. Puedes guardar nuevamente para reintentar." };
  }
  let stageNotified = false;
  if (applicationBefore.stage_id !== stageId && hasRecruitmentStageNotification(stage.stage_key)) {
    try {
      await sendRecruitmentStageNotification({ applicationId, companyId: membership.companyId, note: stageNote, stageKey: stage.stage_key });
      stageNotified = true;
    } catch (notificationError) {
      console.error("Recruitment stage notification failed", { applicationId, stageKey: stage.stage_key, message: notificationError instanceof Error ? notificationError.message : "unknown" });
      return { error: "Etapa actualizada, pero no se pudo enviar el aviso por WhatsApp." };
    }
  }
  return {
    success: interviewNotified
      ? "Etapa actualizada. La información de la cita fue enviada por WhatsApp."
      : stageNotified
        ? "Etapa actualizada y notificada por WhatsApp."
      : documentsAlreadyComplete
        ? "Etapa actualizada. Los documentos enviados anteriormente fueron reconocidos y el expediente ya está completo."
      : documentsAwaitingReview
        ? "Etapa actualizada. Ya existen archivos en el expediente; RR.HH. debe revisarlos antes de solicitar documentos adicionales."
      : documentsQueued
        ? "Etapa actualizada. La solicitud de documentos fue programada por WhatsApp."
        : "Etapa actualizada.",
  };
}

export async function scheduleRecruitmentInterview(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  return manageInterview("schedule", formData);
}

export async function rescheduleRecruitmentInterview(_previousState: RecruitmentActionState, formData: FormData): Promise<RecruitmentActionState> {
  return manageInterview("reschedule", formData);
}

export async function cancelRecruitmentInterview(_previousState: RecruitmentActionState, formData: FormData): Promise<RecruitmentActionState> {
  return manageInterview("cancel", formData);
}

async function manageInterview(operation: "schedule" | "reschedule" | "cancel", formData: FormData): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const scheduledAt = requiredText(formData, "scheduled_at");
  const interviewId = requiredText(formData, "interview_id");
  if (!applicationId || (operation !== "schedule" && !interviewId) || (operation !== "cancel" && !scheduledAt)) return { error: "Faltan datos de la entrevista." };

  const scheduledDate = scheduledAt ? parseCostaRicaLocalDateTime(scheduledAt) : null;
  if (operation !== "cancel" && (!scheduledDate || scheduledDate <= new Date())) {
    return { error: "La fecha y hora de la cita deben ser futuras." };
  }
  const durationMinutes = Number(requiredText(formData, "duration_minutes") ?? 30);
  if (operation !== "cancel" && (!Number.isInteger(durationMinutes) || durationMinutes < 10 || durationMinutes > 480)) return { error: "La duración debe estar entre 10 y 480 minutos." };
  const location = optionalText(formData, "location");
  const supabase = await createClient();
  const { data: existingInterview } = operation === "cancel" ? await supabase
    .from("recruitment_interviews")
    .select("id, scheduled_at, duration_minutes, location")
    .eq("company_id", membership.companyId)
    .eq("application_id", applicationId)
    .eq("id", interviewId!).maybeSingle() : { data: null };
  if (operation === "cancel" && !existingInterview) return { error: "No se encontró la entrevista." };
  const { data: resultId, error } = await supabase.rpc("manage_recruitment_interview", {
    target_company_id: membership.companyId, target_application_id: applicationId, operation,
    target_interview_id: interviewId || null, target_scheduled_at: scheduledDate?.toISOString() ?? null,
    target_duration_minutes: durationMinutes, target_location: location,
  });
  if (error || !resultId) {
    const detail = error?.message ?? "";
    if (detail.includes("invalid_interview_stage")) return { error: "La postulación debe estar calificada o pendiente de entrevista para gestionar una cita." };
    if (detail.includes("interview_already_scheduled") || detail.includes("multiple_interviews_scheduled")) return { error: "Ya existe una cita futura. Reprograma o cancela la cita existente." };
    return { error: "No se pudo actualizar la entrevista. Comprueba la etapa y la cita seleccionada." };
  }

  try {
    await sendRecruitmentInterviewNotification({
      applicationId,
      companyId: membership.companyId,
      interviewId: resultId,
      action: operation === "cancel" ? "cancelled" : operation === "reschedule" ? "rescheduled" : "scheduled",
      durationMinutes: existingInterview?.duration_minutes ?? durationMinutes,
      location: existingInterview?.location ?? location,
      scheduledAt: existingInterview?.scheduled_at ?? scheduledDate!.toISOString(),
    });
  } catch (notificationError) {
    console.error("Interview WhatsApp notification failed", {
      applicationId,
      companyId: membership.companyId,
      message: notificationError instanceof Error ? notificationError.message : "unknown",
    });
    revalidatePath(recruitmentPath);
    return { error: "La cita se actualizó, pero no se pudo avisar por WhatsApp. Contacta al postulante manualmente y revisa el canal." };
  }

  revalidatePath(recruitmentPath);
  return { success: `Cita ${operation === "cancel" ? "cancelada" : operation === "reschedule" ? "reprogramada" : "programada"} y notificada por WhatsApp.` };
}

export async function createRecruitmentFollowup(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const dueAt = requiredText(formData, "due_at");
  if (!applicationId || !dueAt) return { error: "Postulación y fecha son obligatorias." };

  const supabase = await createClient();
  const { error } = await supabase.from("recruitment_followups").insert({
    company_id: membership.companyId,
    application_id: applicationId,
    due_at: new Date(dueAt).toISOString(),
    assigned_to: membership.userId,
    note: optionalText(formData, "note"),
  });
  if (error) return { error: "No se pudo crear el seguimiento." };
  revalidatePath(recruitmentPath);
  return { success: "Seguimiento creado." };
}

export async function createRecruitmentStage(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const name = requiredText(formData, "name");
  const category = requiredText(formData, "category");
  if (!name || !category) return { error: "Nombre y categoría son obligatorios." };

  const supabase = await createClient();
  const { data: lastStage } = await supabase
    .from("recruitment_stage_definitions").select("position")
    .eq("company_id", membership.companyId).order("position", { ascending: false })
    .limit(1).maybeSingle();
  const { error } = await supabase.from("recruitment_stage_definitions").insert({
    company_id: membership.companyId,
    stage_key: normalizeKey(name),
    name,
    category,
    position: (lastStage?.position ?? 0) + 10,
    color: requiredText(formData, "color") ?? "gray",
  });
  if (error) return { error: "No se pudo crear la etapa; revisa que el nombre sea único." };
  revalidatePath(recruitmentPath);
  return { success: "Etapa creada." };
}

function parseCostaRicaLocalDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}:00-06:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function forbidden(): RecruitmentActionState {
  return { error: "No tienes permiso para gestionar reclutamiento." };
}

function requiredText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function optionalText(formData: FormData, name: string) {
  return requiredText(formData, name);
}

function normalizeKey(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

async function removeRecruitmentDocuments(
  companyId: string,
  target: { applicationIds?: string[]; candidateId?: string }
) {
  const supabase = await createClient();
  let query = supabase.from("recruitment_candidate_documents")
    .select("storage_path").eq("company_id", companyId);
  query = target.candidateId
    ? query.eq("candidate_id", target.candidateId)
    : query.in("application_id", target.applicationIds ?? []);
  const { data: documents, error } = await query;
  if (error) return "No se pudieron consultar los documentos asociados.";
  const paths = (documents ?? []).map((document) => document.storage_path);
  if (!paths.length) return null;
  try {
    const admin = createAdminClient();
    const { error: storageError } = await admin.storage.from("recruitment-documents").remove(paths);
    return storageError ? "No se pudieron eliminar los documentos asociados." : null;
  } catch {
    return "No se pudieron eliminar los documentos asociados.";
  }
}
