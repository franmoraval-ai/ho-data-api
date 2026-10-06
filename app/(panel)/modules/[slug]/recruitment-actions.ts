"use server";

import { revalidatePath } from "next/cache";
import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageRecruitment } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type RecruitmentActionState = { error?: string; success?: string };
const recruitmentPath = "/modules/recruitment";

async function authorizeRecruitment() {
  const membership = await getCurrentMembership();
  if (!membership || !canManageRecruitment(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "reclutamiento"))) return null;
  return membership;
}

export async function createRecruitmentJob(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const title = requiredText(formData, "title");
  if (!title) return { error: "El nombre de la vacante es obligatorio." };

  const supabase = await createClient();
  const { error } = await supabase.from("recruitment_job_openings").insert({
    company_id: membership.companyId,
    title,
    department: optionalText(formData, "department"),
    location: optionalText(formData, "location"),
    employment_type: requiredText(formData, "employment_type") ?? "full_time",
    description: optionalText(formData, "description"),
    status: "published",
    published_at: new Date().toISOString(),
    created_by: membership.userId,
  });
  if (error) return { error: "No se pudo crear la vacante." };
  revalidatePath(recruitmentPath);
  return { success: "Vacante publicada." };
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
  const { data: applicationBefore } = await supabase.from("recruitment_job_applications")
    .select("document_request_sent_at")
    .eq("id", applicationId).eq("company_id", membership.companyId).maybeSingle();
  const { error } = await supabase.rpc("change_recruitment_application_stage", {
    target_company_id: membership.companyId,
    target_application_id: applicationId,
    target_stage_id: stageId,
    target_note: optionalText(formData, "note"),
    target_hire_date: optionalText(formData, "hire_date"),
  });
  if (error) return { error: "No se pudo cambiar la etapa." };
  const { data: stage } = await supabase.from("recruitment_stage_definitions")
    .select("stage_key").eq("id", stageId).eq("company_id", membership.companyId).maybeSingle();
  let documentsRequested = false;
  if (stage && ["profile_incomplete", "screening", "qualified"].includes(stage.stage_key)) {
    const { error: requirementError } = await supabase.rpc(
      "request_recruitment_documents",
      { target_company_id: membership.companyId, target_application_id: applicationId }
    );
    if (requirementError) return { error: "Etapa actualizada, pero no se pudo crear el checklist documental." };
    if (!applicationBefore?.document_request_sent_at) {
      documentsRequested = await sendRecruitmentDocumentRequest(membership.companyId, applicationId);
      if (documentsRequested) {
        await supabase.from("recruitment_job_applications")
          .update({ document_request_sent_at: new Date().toISOString() })
          .eq("id", applicationId).eq("company_id", membership.companyId);
      }
    }
  }
  revalidatePath(recruitmentPath);
  if (stage && ["profile_incomplete", "screening", "qualified"].includes(stage.stage_key) &&
      !applicationBefore?.document_request_sent_at && !documentsRequested) {
    return { error: "Etapa actualizada y checklist creado, pero WhatsApp no pudo enviar la solicitud. Puedes guardar nuevamente para reintentar." };
  }
  return {
    success: documentsRequested
      ? "Etapa actualizada y documentos solicitados por WhatsApp."
      : "Etapa actualizada.",
  };
}

export async function scheduleRecruitmentInterview(
  _previousState: RecruitmentActionState,
  formData: FormData
): Promise<RecruitmentActionState> {
  const membership = await authorizeRecruitment();
  if (!membership) return forbidden();
  const applicationId = requiredText(formData, "application_id");
  const scheduledAt = requiredText(formData, "scheduled_at");
  if (!applicationId || !scheduledAt) return { error: "Postulación y fecha son obligatorias." };

  const supabase = await createClient();
  const { error } = await supabase.from("recruitment_interviews").insert({
    company_id: membership.companyId,
    application_id: applicationId,
    scheduled_at: new Date(scheduledAt).toISOString(),
    duration_minutes: Number(requiredText(formData, "duration_minutes") ?? 30),
    location: optionalText(formData, "location"),
    interviewer_id: membership.userId,
  });
  if (error) return { error: "No se pudo programar la entrevista." };
  revalidatePath(recruitmentPath);
  return { success: "Entrevista programada." };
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

async function sendRecruitmentDocumentRequest(companyId: string, applicationId: string) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!accessToken) return false;
  const admin = createAdminClient();
  const { data: application } = await admin.from("recruitment_job_applications")
    .select("candidate_id").eq("id", applicationId).eq("company_id", companyId).maybeSingle();
  if (!application) return false;
  const { data: candidate } = await admin.from("recruitment_candidate_profiles")
    .select("contact_id, whatsapp_conversation_id, phone, first_name, last_name")
    .eq("id", application.candidate_id).eq("company_id", companyId).maybeSingle();
  if (!candidate?.phone || !candidate.contact_id || !candidate.whatsapp_conversation_id) return false;
  const { data: conversation } = await admin.from("conversations")
    .select("whatsapp_number_id").eq("id", candidate.whatsapp_conversation_id).maybeSingle();
  if (!conversation?.whatsapp_number_id) return false;
  const { data: channel } = await admin.from("whatsapp_numbers")
    .select("phone_number_id").eq("id", conversation.whatsapp_number_id).maybeSingle();
  if (!channel?.phone_number_id) return false;

  const replyText =
    "¡Buenas noticias! Su postulación avanzó a preselección. Para completar su expediente, envíe los documentos uno por uno.\n\nPrimero: *Cédula por delante*.\n\nPuede enviar una foto clara o un archivo PDF.";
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
  const result = await response.json() as { messages?: Array<{ id?: string }> };
  const messageId = result.messages?.[0]?.id;
  if (!response.ok || !messageId) return false;

  await admin.from("messages").upsert({
    company_id: companyId,
    contact_id: candidate.contact_id,
    conversation_id: candidate.whatsapp_conversation_id,
    whatsapp_message_id: messageId,
    phone_number: candidate.phone,
    contact_name: `${candidate.first_name} ${candidate.last_name ?? ""}`.trim(),
    message_type: "text",
    message_text: replyText,
    direction: "outbound",
    status: "sent",
    raw_payload: result,
  }, { onConflict: "whatsapp_message_id", ignoreDuplicates: true });
  return true;
}