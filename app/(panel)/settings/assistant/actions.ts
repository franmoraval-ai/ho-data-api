"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export type AssistantSettingsState = {
  error?: string;
  success?: string;
};

function optionalFormValue(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? "").trim();
  return value || null;
}

export async function saveCompanyAssistantConfiguration(
  _previousState: AssistantSettingsState,
  formData: FormData
): Promise<AssistantSettingsState> {
  const membership = await getCurrentMembership();
  const requestedCompanyId = String(formData.get("company_id") ?? "");
  if (
    !membership ||
    !canManageUsers(membership.role) ||
    requestedCompanyId !== membership.companyId
  ) {
    return { error: "No tienes permiso para configurar este asistente." };
  }

  const assistantId = String(formData.get("assistant_id") ?? "").trim();
  const whatsappNumberId = String(formData.get("whatsapp_number_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const systemPrompt = String(formData.get("system_prompt") ?? "").trim();
  const welcomeMessage = optionalFormValue(formData, "welcome_message");
  const fallbackMessage = optionalFormValue(formData, "fallback_message");
  const active = formData.get("active") === "true";

  if (!whatsappNumberId) return { error: "Selecciona un número de WhatsApp." };
  if (!name || name.length > 120) {
    return { error: "El nombre del asistente es obligatorio y admite hasta 120 caracteres." };
  }
  if (!area || area.length > 120) {
    return { error: "El área es obligatoria y admite hasta 120 caracteres." };
  }
  if (systemPrompt.length < 20 || systemPrompt.length > 12000) {
    return { error: "Las instrucciones deben contener entre 20 y 12.000 caracteres." };
  }
  if ((welcomeMessage?.length ?? 0) > 2000 || (fallbackMessage?.length ?? 0) > 2000) {
    return { error: "Los mensajes automáticos admiten hasta 2.000 caracteres." };
  }

  const admin = createAdminClient();
  const number = await admin
    .from("whatsapp_numbers")
    .select("id")
    .eq("id", whatsappNumberId)
    .eq("company_id", membership.companyId)
    .eq("mode", "commercial")
    .maybeSingle();
  if (number.error || !number.data) {
    return { error: "El número seleccionado no pertenece a tu empresa." };
  }

  const values = {
    name,
    area,
    system_prompt: systemPrompt,
    welcome_message: welcomeMessage,
    fallback_message: fallbackMessage,
    // Keep it inactive while assignments are cleared. The database has a
    // legacy trigger that otherwise reassigns active default assistants.
    active: false,
    updated_at: new Date().toISOString(),
  };

  let savedAssistantId = assistantId;
  if (assistantId) {
    const updated = await admin
      .from("assistants")
      .update(values)
      .eq("id", assistantId)
      .eq("company_id", membership.companyId)
      .select("id")
      .maybeSingle();
    if (updated.error || !updated.data) {
      return { error: "No fue posible actualizar el asistente." };
    }
    savedAssistantId = updated.data.id;
  } else {
    const created = await admin
      .from("assistants")
      .insert({ company_id: membership.companyId, ...values })
      .select("id")
      .single();
    if (created.error || !created.data) {
      return { error: "No fue posible crear el asistente." };
    }
    savedAssistantId = created.data.id;
  }

  const deactivatedAssistants = await admin
    .from("assistants")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("company_id", membership.companyId);
  if (deactivatedAssistants.error) {
    return { error: "El asistente se guardó, pero no fue posible apagar las asignaciones anteriores." };
  }

  // Keep automation exclusive to the commercial number selected in this form.
  const previousAssignments = await admin
    .from("whatsapp_numbers")
    .update({ assistant_id: null })
    .eq("company_id", membership.companyId)
    .eq("mode", "commercial");
  if (previousAssignments.error) {
    return { error: "El asistente se guardó, pero no fue posible actualizar sus canales." };
  }

  if (active) {
    const assignment = await admin
      .from("whatsapp_numbers")
      .update({ assistant_id: savedAssistantId })
      .eq("id", whatsappNumberId)
      .eq("company_id", membership.companyId)
      .eq("mode", "commercial");
    if (assignment.error) {
      return { error: "El asistente se guardó, pero no fue posible asignarlo al número." };
    }
  }

  if (active) {
    const activation = await admin
      .from("assistants")
      .update({ active: true, updated_at: new Date().toISOString() })
      .eq("id", savedAssistantId)
      .eq("company_id", membership.companyId)
      .select("id")
      .maybeSingle();
    if (activation.error || !activation.data) {
      return { error: "El número fue seleccionado, pero no fue posible encender el bot." };
    }
  }

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: active ? "assistant.self_service_configured" : "assistant.self_service_paused",
    resource_type: "assistant",
    resource_id: savedAssistantId,
    details: { whatsapp_number_id: whatsappNumberId, active },
  });

  revalidatePath("/settings/assistant");
  revalidatePath("/dashboard");
  revalidatePath(`/clients/${membership.companyId}`);
  return {
    success: active
      ? "Bot actualizado y encendido."
      : "Bot actualizado y apagado. Los mensajes seguirán guardándose sin respuesta automática.",
  };
}
