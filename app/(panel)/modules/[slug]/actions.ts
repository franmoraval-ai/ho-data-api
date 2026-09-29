"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import {
  cleanHrDocumentName,
  hasValidHrDocumentSignature,
  hrDocumentExtension,
  hrDocumentTypes,
  isHrDocumentMime,
  maxHrDocumentBytes,
} from "@/lib/hr/documents";
import { canManageHr } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type HrActionState = { error?: string; success?: string };
export const initialHrActionState: HrActionState = {};

async function authorizeHr() {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageHr(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "rrhh"))) return null;
  return membership;
}

export async function createHrPerson(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };

  const fullName = formData.get("full_name");
  const personType = formData.get("person_type");
  if (typeof fullName !== "string" || !fullName.trim() || !["employee", "candidate"].includes(String(personType))) {
    return { error: "Nombre y tipo son obligatorios." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("hr_people").insert({
    company_id: membership.companyId,
    full_name: fullName.trim(),
    person_type: personType,
    email: cleanOptional(formData.get("email")),
    phone: cleanOptional(formData.get("phone")),
    position: cleanOptional(formData.get("position")),
    department: cleanOptional(formData.get("department")),
    status: personType === "candidate" ? "active" : "active",
  });
  if (error) return { error: "No se pudo crear la persona." };

  revalidatePath("/modules/hr");
  return { success: "Persona registrada." };
}

export async function updateHrPersonStatus(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };
  const personId = formData.get("person_id");
  const status = formData.get("status");
  const allowed = ["active", "inactive", "on_leave", "hired", "rejected", "archived"];
  if (typeof personId !== "string" || typeof status !== "string" || !allowed.includes(status)) {
    return { error: "Estado inválido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hr_people")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", personId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "No se pudo actualizar la persona." };

  revalidatePath("/modules/hr");
  return { success: "Estado actualizado." };
}

export async function updateHrPersonProfile(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };

  const personId = formData.get("person_id");
  const fullName = formData.get("full_name");
  const personType = formData.get("person_type");
  const status = formData.get("status");
  const email = cleanOptional(formData.get("email"));
  const hiredAt = cleanOptional(formData.get("hired_at"));
  const allowedTypes = ["employee", "candidate"];
  const allowedStatuses = ["active", "inactive", "on_leave", "hired", "rejected", "archived"];

  if (
    typeof personId !== "string" ||
    typeof fullName !== "string" ||
    !fullName.trim() ||
    typeof personType !== "string" ||
    !allowedTypes.includes(personType) ||
    typeof status !== "string" ||
    !allowedStatuses.includes(status) ||
    (email !== null && !/^\S+@\S+\.\S+$/.test(email)) ||
    (hiredAt !== null && !/^\d{4}-\d{2}-\d{2}$/.test(hiredAt))
  ) {
    return { error: "Revisa los datos del perfil." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hr_people")
    .update({
      full_name: fullName.trim(),
      person_type: personType,
      employee_code: cleanOptional(formData.get("employee_code")),
      email,
      phone: cleanOptional(formData.get("phone")),
      position: cleanOptional(formData.get("position")),
      department: cleanOptional(formData.get("department")),
      status,
      hired_at: hiredAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", personId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el perfil." };

  revalidatePath("/modules/hr");
  revalidatePath(`/modules/hr/people/${personId}`);
  return { success: "Perfil actualizado." };
}

export async function uploadHrDocument(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };

  const personId = formData.get("person_id");
  const documentType = formData.get("document_type");
  const file = formData.get("file");
  if (
    typeof personId !== "string" ||
    typeof documentType !== "string" ||
    !hrDocumentTypes.includes(documentType as (typeof hrDocumentTypes)[number]) ||
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > maxHrDocumentBytes ||
    !isHrDocumentMime(file.type) ||
    !(await hasValidHrDocumentSignature(file))
  ) {
    return { error: "Usa un PDF, JPG o PNG válido de hasta 3 MB." };
  }

  const supabase = await createClient();
  const { data: person } = await supabase
    .from("hr_people")
    .select("id")
    .eq("id", personId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!person) return { error: "La persona no pertenece a esta empresa." };

  const storagePath = `${membership.companyId}/${personId}/${crypto.randomUUID()}.${hrDocumentExtension(file.type)}`;
  const { error: uploadError } = await supabase.storage
    .from("hr-documents")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: "No se pudo almacenar el documento." };

  const { error: metadataError } = await supabase.from("hr_documents").insert({
    company_id: membership.companyId,
    person_id: personId,
    document_type: documentType,
    file_name: cleanHrDocumentName(file.name),
    storage_path: storagePath,
    mime_type: file.type,
    size_bytes: file.size,
    uploaded_by: membership.userId,
  });

  if (metadataError) {
    await supabase.storage.from("hr-documents").remove([storagePath]);
    return { error: "No se pudo registrar el documento." };
  }

  revalidatePath(`/modules/hr/people/${personId}`);
  return { success: "Documento agregado." };
}

export async function deleteHrDocument(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };

  const documentId = formData.get("document_id");
  if (typeof documentId !== "string") return { error: "Documento inválido." };

  const supabase = await createClient();
  const { data: document } = await supabase
    .from("hr_documents")
    .select("id, person_id, storage_path")
    .eq("id", documentId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!document) return { error: "El documento no existe." };

  const { error: storageError } = await supabase.storage
    .from("hr-documents")
    .remove([document.storage_path]);
  if (storageError) return { error: "No se pudo eliminar el archivo." };

  const { error: metadataError } = await supabase
    .from("hr_documents")
    .delete()
    .eq("id", document.id)
    .eq("company_id", membership.companyId);
  if (metadataError) return { error: "No se pudo eliminar el registro." };

  revalidatePath(`/modules/hr/people/${document.person_id}`);
  return { success: "Documento eliminado." };
}

export async function createHrRequest(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };
  const title = formData.get("title");
  const requestType = formData.get("request_type");
  const allowed = ["vacation", "permission", "sick_leave", "certificate", "inquiry", "document", "other"];
  if (typeof title !== "string" || !title.trim() || typeof requestType !== "string" || !allowed.includes(requestType)) {
    return { error: "Título y tipo son obligatorios." };
  }

  const supabase = await createClient();
  const personId = cleanOptional(formData.get("person_id"));
  const { error } = await supabase.from("hr_requests").insert({
    company_id: membership.companyId,
    person_id: personId,
    request_type: requestType,
    title: title.trim(),
    description: cleanOptional(formData.get("description")),
    starts_on: cleanOptional(formData.get("starts_on")),
    ends_on: cleanOptional(formData.get("ends_on")),
  });
  if (error) return { error: "No se pudo crear la solicitud." };

  revalidatePath("/modules/hr");
  return { success: "Solicitud registrada." };
}

export async function updateHrRequestStatus(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };
  const requestId = formData.get("request_id");
  const status = formData.get("status");
  const allowed = ["pending", "in_review", "approved", "rejected", "resolved", "cancelled"];
  if (typeof requestId !== "string" || typeof status !== "string" || !allowed.includes(status)) {
    return { error: "Estado inválido." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hr_requests")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "No se pudo actualizar la solicitud." };

  revalidatePath("/modules/hr");
  return { success: "Solicitud actualizada." };
}

export async function createHrEvaluation(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para gestionar RRHH." };
  const personId = formData.get("person_id");
  const name = formData.get("name");
  if (typeof personId !== "string" || !personId || typeof name !== "string" || !name.trim()) {
    return { error: "Persona y evaluación son obligatorias." };
  }

  const supabase = await createClient();
  const { data: person } = await supabase
    .from("hr_people")
    .select("id")
    .eq("id", personId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!person) return { error: "La persona no pertenece a esta empresa." };

  const { error } = await supabase.from("hr_evaluations").insert({
    company_id: membership.companyId,
    person_id: personId,
    name: name.trim(),
    status: "draft",
    competencies: ["procedimiento", "observación", "manejo de incidentes", "redacción de bitácora", "ética y cumplimiento"],
  });
  if (error) return { error: "No se pudo crear la evaluación." };

  revalidatePath("/modules/hr");
  return { success: "Evaluación creada para revisión humana." };
}

export async function reviewHrEvaluation(
  _previousState: HrActionState,
  formData: FormData
): Promise<HrActionState> {
  const membership = await authorizeHr();
  if (!membership) return { error: "No tienes permiso para revisar evaluaciones." };
  const evaluationId = formData.get("evaluation_id");
  if (typeof evaluationId !== "string") return { error: "Evaluación inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hr_evaluations")
    .update({
      status: "reviewed",
      human_review_status: "reviewed",
      reviewed_by: membership.userId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", evaluationId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();
  if (error || !data) return { error: "No se pudo cerrar la revisión." };

  revalidatePath("/modules/hr");
  return { success: "Revisión humana registrada." };
}

function cleanOptional(value: FormDataEntryValue | null) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}