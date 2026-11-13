"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageHr, canSubmitSafetyInspections } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type SafetyActionState = { error?: string; success?: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cleanOptional(value: FormDataEntryValue | null) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseQuestionList(rawValue: FormDataEntryValue | null) {
  if (typeof rawValue !== "string") return [];
  const questions = rawValue
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 3 && line.length <= 300);
  return [...new Set(questions)];
}

function normalizePointCode(codeRaw: FormDataEntryValue | null, nameRaw: FormDataEntryValue | null) {
  const base = (typeof codeRaw === "string" && codeRaw.trim()) || (typeof nameRaw === "string" && nameRaw.trim()) || "";
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function parseReminderDays(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function normalizeDate(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  return raw;
}

async function authorizeSafetyCatalog(requiredModule: "listas-control" | "puntos-nfc") {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageHr(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, requiredModule))) return null;
  return membership;
}

async function authorizeSafetyOperations(requiredModule: "inspecciones") {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canSubmitSafetyInspections(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, requiredModule))) return null;
  return membership;
}

async function authorizeSafetyTraining(requiredModule: "capacitaciones") {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageHr(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, requiredModule))) return null;
  return membership;
}

export async function createSafetyChecklist(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para gestionar listas de control." };

  const title = String(formData.get("title") ?? "").trim();
  const description = cleanOptional(formData.get("description"));
  const questions = parseQuestionList(formData.get("questions"));

  if (title.length < 3 || title.length > 160) return { error: "El nombre de la lista debe tener entre 3 y 160 caracteres." };
  if (!questions.length) return { error: "Agrega al menos una pregunta válida." };

  const supabase = await createClient();
  const { data: checklist, error: checklistError } = await supabase
    .from("safety_checklists")
    .insert({ company_id: membership.companyId, title, description, active: true, updated_at: new Date().toISOString() })
    .select("id")
    .maybeSingle();

  if (checklistError || !checklist) return { error: "No se pudo crear la lista de control." };

  const itemRows = questions.map((prompt, position) => ({
    company_id: membership.companyId,
    checklist_id: checklist.id,
    prompt,
    position,
    required: true,
    response_type: "pass_fail_na",
    updated_at: new Date().toISOString(),
  }));

  const { error: itemsError } = await supabase.from("safety_checklist_items").insert(itemRows);
  if (itemsError) {
    await supabase.from("safety_checklists").delete().eq("id", checklist.id).eq("company_id", membership.companyId);
    return { error: "No se pudieron registrar las preguntas." };
  }

  revalidatePath("/modules/listas-control");
  revalidatePath("/modules/puntos-nfc");
  return { success: "Lista de control creada." };
}

export async function updateSafetyChecklist(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para gestionar listas de control." };

  const checklistId = String(formData.get("checklist_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = cleanOptional(formData.get("description"));
  const active = String(formData.get("active") ?? "true") === "true";
  const questions = parseQuestionList(formData.get("questions"));

  if (!uuidPattern.test(checklistId)) return { error: "La lista seleccionada no es válida." };
  if (title.length < 3 || title.length > 160) return { error: "El nombre de la lista debe tener entre 3 y 160 caracteres." };
  if (!questions.length) return { error: "Mantén al menos una pregunta válida." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("safety_checklists")
    .update({ title, description, active, updated_at: new Date().toISOString() })
    .eq("id", checklistId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar la lista de control." };

  await supabase.from("safety_checklist_items").delete().eq("checklist_id", checklistId).eq("company_id", membership.companyId);
  const itemRows = questions.map((prompt, position) => ({
    company_id: membership.companyId,
    checklist_id: checklistId,
    prompt,
    position,
    required: true,
    response_type: "pass_fail_na",
    updated_at: new Date().toISOString(),
  }));
  const { error: itemsError } = await supabase.from("safety_checklist_items").insert(itemRows);
  if (itemsError) return { error: "No se pudieron actualizar las preguntas." };

  revalidatePath("/modules/listas-control");
  revalidatePath("/modules/puntos-nfc");
  return { success: "Lista de control actualizada." };
}

export async function deleteSafetyChecklist(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para eliminar listas." };

  const checklistId = String(formData.get("checklist_id") ?? "");
  if (!uuidPattern.test(checklistId)) return { error: "La lista seleccionada no es válida." };

  const supabase = await createClient();
  const { error } = await supabase.from("safety_checklists").delete().eq("id", checklistId).eq("company_id", membership.companyId);
  if (error) return { error: "No se pudo eliminar la lista de control." };

  revalidatePath("/modules/listas-control");
  revalidatePath("/modules/puntos-nfc");
  return { success: "Lista eliminada." };
}

export async function createSafetyPoint(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("puntos-nfc");
  if (!membership) return { error: "No tienes permiso para gestionar puntos NFC." };

  const name = String(formData.get("name") ?? "").trim();
  const code = normalizePointCode(formData.get("code"), formData.get("name"));
  const location = cleanOptional(formData.get("location"));
  const checklistId = cleanOptional(formData.get("checklist_id"));

  if (name.length < 2 || name.length > 160) return { error: "El nombre del punto debe tener entre 2 y 160 caracteres." };
  if (!code || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code)) return { error: "El código del punto no es válido." };

  const supabase = await createClient();
  if (checklistId) {
    const { data: checklist } = await supabase.from("safety_checklists").select("id").eq("id", checklistId).eq("company_id", membership.companyId).maybeSingle();
    if (!checklist) return { error: "La lista seleccionada no existe en esta empresa." };
  }

  const { error } = await supabase.from("safety_points").insert({
    company_id: membership.companyId,
    checklist_id: checklistId,
    name,
    code,
    location,
    active: true,
    updated_at: new Date().toISOString(),
  });

  if (error?.code === "23505") return { error: "Ya existe un punto con ese código." };
  if (error) return { error: "No se pudo crear el punto NFC." };

  revalidatePath("/modules/puntos-nfc");
  revalidatePath("/modules/inspecciones");
  return { success: "Punto NFC creado." };
}

export async function updateSafetyPoint(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("puntos-nfc");
  if (!membership) return { error: "No tienes permiso para gestionar puntos NFC." };

  const pointId = String(formData.get("point_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const code = normalizePointCode(formData.get("code"), formData.get("name"));
  const location = cleanOptional(formData.get("location"));
  const checklistId = cleanOptional(formData.get("checklist_id"));
  const active = String(formData.get("active") ?? "true") === "true";

  if (!uuidPattern.test(pointId)) return { error: "El punto seleccionado no es válido." };
  if (name.length < 2 || name.length > 160) return { error: "El nombre del punto debe tener entre 2 y 160 caracteres." };
  if (!code || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code)) return { error: "El código del punto no es válido." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("safety_points")
    .update({ name, code, location, checklist_id: checklistId, active, updated_at: new Date().toISOString() })
    .eq("id", pointId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error?.code === "23505") return { error: "Ya existe un punto con ese código." };
  if (error || !data) return { error: "No se pudo actualizar el punto NFC." };

  revalidatePath("/modules/puntos-nfc");
  revalidatePath("/modules/inspecciones");
  return { success: "Punto NFC actualizado." };
}

export async function deleteSafetyPoint(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("puntos-nfc");
  if (!membership) return { error: "No tienes permiso para eliminar puntos NFC." };

  const pointId = String(formData.get("point_id") ?? "");
  if (!uuidPattern.test(pointId)) return { error: "El punto seleccionado no es válido." };

  const supabase = await createClient();
  const { error } = await supabase.from("safety_points").delete().eq("id", pointId).eq("company_id", membership.companyId);
  if (error) return { error: "No se pudo eliminar el punto NFC." };

  revalidatePath("/modules/puntos-nfc");
  revalidatePath("/modules/inspecciones");
  return { success: "Punto eliminado." };
}

export async function createSafetyInspection(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyOperations("inspecciones");
  if (!membership) return { error: "No tienes permiso para registrar inspecciones." };

  const pointId = String(formData.get("point_id") ?? "");
  const notes = cleanOptional(formData.get("notes"));
  if (!uuidPattern.test(pointId)) return { error: "Selecciona un punto NFC válido." };

  const supabase = await createClient();
  const { data: point } = await supabase
    .from("safety_points")
    .select("id, code, checklist_id, active")
    .eq("id", pointId)
    .eq("company_id", membership.companyId)
    .maybeSingle();

  if (!point || !point.active) return { error: "El punto seleccionado no está disponible." };
  if (!point.checklist_id) return { error: "El punto no tiene lista de control asignada." };

  const { data: checklistItems } = await supabase
    .from("safety_checklist_items")
    .select("id")
    .eq("company_id", membership.companyId)
    .eq("checklist_id", point.checklist_id)
    .order("position", { ascending: true });

  if (!checklistItems?.length) return { error: "La lista asignada al punto no tiene preguntas disponibles." };

  const answers = checklistItems.map((item) => ({
    checklist_item_id: item.id,
    response: String(formData.get(`answer_${item.id}`) ?? ""),
  }));

  if (answers.some((item) => !["pass", "fail", "na"].includes(item.response))) {
    return { error: "Completa todas las respuestas de la inspección." };
  }

  const failCount = answers.filter((item) => item.response === "fail").length;
  const passCount = answers.filter((item) => item.response === "pass").length;
  const result = failCount > 0 ? (passCount > 0 ? "mixed" : "fail") : (passCount > 0 ? "pass" : "na");

  const { data: inspection, error: inspectionError } = await supabase
    .from("safety_inspections")
    .insert({
      company_id: membership.companyId,
      point_id: point.id,
      checklist_id: point.checklist_id,
      inspector_user_id: membership.userId,
      status: "completed",
      result,
      notes,
      inspected_at: new Date().toISOString(),
      metadata: {},
    })
    .select("id")
    .maybeSingle();

  if (inspectionError || !inspection) return { error: "No se pudo crear la inspección." };

  const { error: answersError } = await supabase.from("safety_inspection_answers").insert(
    answers.map((item) => ({
      company_id: membership.companyId,
      inspection_id: inspection.id,
      checklist_item_id: item.checklist_item_id,
      response: item.response,
    }))
  );

  if (answersError) {
    await supabase.from("safety_inspections").delete().eq("id", inspection.id).eq("company_id", membership.companyId);
    return { error: "No se pudieron registrar las respuestas de la inspección." };
  }

  revalidatePath("/modules/inspecciones");
  revalidatePath("/modules/puntos-nfc");
  revalidatePath(`/p/${point.code}`);
  return { success: "Inspección registrada correctamente." };
}

export async function createSafetyEmployee(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyTraining("capacitaciones");
  if (!membership) return { error: "No tienes permiso para gestionar colaboradores." };

  const fullName = String(formData.get("full_name") ?? "").trim();
  const position = cleanOptional(formData.get("position"));
  const employeeCode = cleanOptional(formData.get("employee_code"));
  const email = cleanOptional(formData.get("email"));

  if (fullName.length < 2 || fullName.length > 200) return { error: "El nombre del colaborador debe tener entre 2 y 200 caracteres." };
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: "Ingresa un correo válido para el colaborador." };

  const supabase = await createClient();
  const { error } = await supabase.from("safety_employees").insert({
    company_id: membership.companyId,
    employee_code: employeeCode,
    full_name: fullName,
    position,
    email,
    status: "active",
    updated_at: new Date().toISOString(),
  });

  if (error?.code === "23505") return { error: "Ya existe un colaborador con ese código." };
  if (error) return { error: "No se pudo registrar el colaborador." };

  revalidatePath("/modules/capacitaciones");
  return { success: "Colaborador registrado." };
}

export async function updateSafetyEmployeeStatus(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyTraining("capacitaciones");
  if (!membership) return { error: "No tienes permiso para actualizar colaboradores." };

  const employeeId = String(formData.get("employee_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!uuidPattern.test(employeeId) || !["active", "inactive"].includes(status)) {
    return { error: "Los datos del colaborador no son válidos." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("safety_employees")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", employeeId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el estado del colaborador." };

  revalidatePath("/modules/capacitaciones");
  return { success: "Estado del colaborador actualizado." };
}

export async function createSafetyTraining(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyTraining("capacitaciones");
  if (!membership) return { error: "No tienes permiso para gestionar capacitaciones." };

  const title = String(formData.get("title") ?? "").trim();
  const sessionDate = String(formData.get("session_date") ?? "").trim();
  const instructor = cleanOptional(formData.get("instructor"));
  const notes = cleanOptional(formData.get("notes"));

  if (title.length < 3 || title.length > 200) return { error: "El título de la sesión debe tener entre 3 y 200 caracteres." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) return { error: "Selecciona una fecha válida para la sesión." };

  const supabase = await createClient();
  const { error } = await supabase.from("safety_trainings").insert({
    company_id: membership.companyId,
    title,
    session_date: sessionDate,
    instructor,
    notes,
    status: "scheduled",
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: "No se pudo crear la sesión de capacitación." };

  revalidatePath("/modules/capacitaciones");
  return { success: "Sesión de capacitación creada." };
}

export async function updateSafetyTrainingStatus(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyTraining("capacitaciones");
  if (!membership) return { error: "No tienes permiso para gestionar capacitaciones." };

  const trainingId = String(formData.get("training_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!uuidPattern.test(trainingId) || !["scheduled", "completed", "cancelled"].includes(status)) {
    return { error: "Los datos de la sesión no son válidos." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("safety_trainings")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", trainingId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el estado de la sesión." };

  revalidatePath("/modules/capacitaciones");
  return { success: "Estado de sesión actualizado." };
}

export async function recordSafetyTrainingAttendance(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyTraining("capacitaciones");
  if (!membership) return { error: "No tienes permiso para registrar asistencia." };

  const trainingId = String(formData.get("training_id") ?? "");
  const employeeId = String(formData.get("employee_id") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!uuidPattern.test(trainingId) || !uuidPattern.test(employeeId) || !["present", "absent", "justified"].includes(status)) {
    return { error: "La asistencia no contiene datos válidos." };
  }

  const supabase = await createClient();
  const [trainingResult, employeeResult] = await Promise.all([
    supabase.from("safety_trainings").select("id").eq("id", trainingId).eq("company_id", membership.companyId).maybeSingle(),
    supabase.from("safety_employees").select("id").eq("id", employeeId).eq("company_id", membership.companyId).maybeSingle(),
  ]);

  if (!trainingResult.data || !employeeResult.data) {
    return { error: "La sesión o el colaborador no pertenecen a esta empresa." };
  }

  const { error } = await supabase.from("safety_training_attendance").upsert(
    {
      company_id: membership.companyId,
      training_id: trainingId,
      employee_id: employeeId,
      status,
      recorded_by: membership.userId,
      recorded_at: new Date().toISOString(),
    },
    { onConflict: "company_id,training_id,employee_id" }
  );

  if (error) return { error: "No se pudo registrar la asistencia." };

  revalidatePath("/modules/capacitaciones");
  return { success: "Asistencia registrada." };
}

export async function createSafetyExpirationItem(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para gestionar recordatorios de vencimiento." };

  const itemName = String(formData.get("item_name") ?? "").trim();
  const itemType = cleanOptional(formData.get("item_type"));
  const serialNumber = cleanOptional(formData.get("serial_number"));
  const expiresOn = normalizeDate(formData.get("expires_on"));
  const remindBeforeDays = parseReminderDays(formData.get("remind_before_days"));
  const notes = cleanOptional(formData.get("notes"));
  const checklistId = String(formData.get("checklist_id") ?? "").trim();
  const pointId = cleanOptional(formData.get("point_id"));

  if (itemName.length < 2 || itemName.length > 200) {
    return { error: "El nombre del insumo debe tener entre 2 y 200 caracteres." };
  }
  if (!expiresOn) return { error: "Selecciona una fecha de vencimiento válida." };
  if (!Number.isInteger(remindBeforeDays) || remindBeforeDays < 0 || remindBeforeDays > 365) {
    return { error: "Los días de recordatorio deben estar entre 0 y 365." };
  }
  if (!uuidPattern.test(checklistId)) return { error: "Debes asociar el control preventivo a una lista válida." };
  if (pointId && !uuidPattern.test(pointId)) return { error: "El punto seleccionado no es válido." };

  const supabase = await createClient();
  const { data: checklist } = await supabase
    .from("safety_checklists")
    .select("id")
    .eq("id", checklistId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!checklist) return { error: "La lista seleccionada no pertenece a esta empresa." };

  if (pointId) {
    const { data: point } = await supabase
      .from("safety_points")
      .select("id, checklist_id")
      .eq("id", pointId)
      .eq("company_id", membership.companyId)
      .maybeSingle();
    if (!point) return { error: "El punto seleccionado no pertenece a esta empresa." };
    if (point.checklist_id && point.checklist_id !== checklistId) {
      return { error: "El punto seleccionado está ligado a otra lista de control." };
    }
  }

  const { error } = await supabase.from("safety_expiration_items").insert({
    company_id: membership.companyId,
    checklist_id: checklistId,
    point_id: pointId,
    item_name: itemName,
    item_type: itemType,
    serial_number: serialNumber,
    expires_on: expiresOn,
    remind_before_days: remindBeforeDays,
    notes,
    active: true,
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: "No se pudo crear el recordatorio." };
  revalidatePath("/modules/listas-control");
  return { success: "Recordatorio creado." };
}

export async function updateSafetyExpirationItem(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para actualizar recordatorios." };

  const reminderId = String(formData.get("reminder_id") ?? "").trim();
  const itemName = String(formData.get("item_name") ?? "").trim();
  const itemType = cleanOptional(formData.get("item_type"));
  const serialNumber = cleanOptional(formData.get("serial_number"));
  const expiresOn = normalizeDate(formData.get("expires_on"));
  const remindBeforeDays = parseReminderDays(formData.get("remind_before_days"));
  const notes = cleanOptional(formData.get("notes"));
  const checklistId = String(formData.get("checklist_id") ?? "").trim();
  const pointId = cleanOptional(formData.get("point_id"));
  const active = String(formData.get("active") ?? "true") === "true";

  if (!uuidPattern.test(reminderId)) return { error: "El recordatorio seleccionado no es válido." };
  if (itemName.length < 2 || itemName.length > 200) {
    return { error: "El nombre del insumo debe tener entre 2 y 200 caracteres." };
  }
  if (!expiresOn) return { error: "Selecciona una fecha de vencimiento válida." };
  if (!Number.isInteger(remindBeforeDays) || remindBeforeDays < 0 || remindBeforeDays > 365) {
    return { error: "Los días de recordatorio deben estar entre 0 y 365." };
  }
  if (!uuidPattern.test(checklistId)) return { error: "Debes asociar el control preventivo a una lista válida." };
  if (pointId && !uuidPattern.test(pointId)) return { error: "El punto seleccionado no es válido." };

  const supabase = await createClient();
  const { data: checklist } = await supabase
    .from("safety_checklists")
    .select("id")
    .eq("id", checklistId)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!checklist) return { error: "La lista seleccionada no pertenece a esta empresa." };

  if (pointId) {
    const { data: point } = await supabase
      .from("safety_points")
      .select("id, checklist_id")
      .eq("id", pointId)
      .eq("company_id", membership.companyId)
      .maybeSingle();
    if (!point) return { error: "El punto seleccionado no pertenece a esta empresa." };
    if (point.checklist_id && point.checklist_id !== checklistId) {
      return { error: "El punto seleccionado está ligado a otra lista de control." };
    }
  }

  const { data, error } = await supabase
    .from("safety_expiration_items")
    .update({
      item_name: itemName,
      item_type: itemType,
      serial_number: serialNumber,
      expires_on: expiresOn,
      remind_before_days: remindBeforeDays,
      notes,
      checklist_id: checklistId,
      point_id: pointId,
      active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", reminderId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "No se pudo actualizar el recordatorio." };
  revalidatePath("/modules/listas-control");
  return { success: "Recordatorio actualizado." };
}

export async function deleteSafetyExpirationItem(_prev: SafetyActionState, formData: FormData): Promise<SafetyActionState> {
  const membership = await authorizeSafetyCatalog("listas-control");
  if (!membership) return { error: "No tienes permiso para eliminar recordatorios." };

  const reminderId = String(formData.get("reminder_id") ?? "").trim();
  if (!uuidPattern.test(reminderId)) return { error: "El recordatorio seleccionado no es válido." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("safety_expiration_items")
    .delete()
    .eq("id", reminderId)
    .eq("company_id", membership.companyId);

  if (error) return { error: "No se pudo eliminar el recordatorio." };
  revalidatePath("/modules/listas-control");
  return { success: "Recordatorio eliminado." };
}
