"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export type AssistantSettingsState = {
  error?: string;
  success?: string;
};

export async function saveWhatsAppNumberSla(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership || !canManageUsers(membership.role)) return;

  const whatsappNumberId = String(formData.get("whatsapp_number_id") ?? "");
  const responseSlaMinutes = Number(formData.get("response_sla_minutes"));
  if (!whatsappNumberId || !Number.isInteger(responseSlaMinutes) || responseSlaMinutes < 5 || responseSlaMinutes > 1440) return;

  const admin = createAdminClient();
  const { data: number } = await admin.from("whatsapp_numbers")
    .update({ response_sla_minutes: responseSlaMinutes })
    .eq("id", whatsappNumberId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();
  if (!number) return;

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: "whatsapp_number.response_sla_updated",
    resource_type: "whatsapp_number",
    resource_id: number.id,
    details: { response_sla_minutes: responseSlaMinutes },
  });
  revalidatePath("/settings/assistant");
  revalidatePath("/webhooks");
  revalidatePath("/conversations");
}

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
  const whatsappNumberIds = [...new Set(
    formData.getAll("whatsapp_number_ids").map((value) => String(value).trim()).filter(Boolean)
  )];
  const name = String(formData.get("name") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const systemPrompt = String(formData.get("system_prompt") ?? "").trim();
  const welcomeMessage = optionalFormValue(formData, "welcome_message");
  const fallbackMessage = optionalFormValue(formData, "fallback_message");
  const active = formData.get("active") === "true";

  if (active && !whatsappNumberIds.length) {
    return { error: "Selecciona al menos un número para encender el bot." };
  }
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
  const numberLookup = await admin
    .from("whatsapp_numbers")
    .select("id, assistant_id")
    .eq("company_id", membership.companyId)
    .eq("mode", "commercial")
    .eq("active", true);
  if (numberLookup.error) return { error: "No fue posible validar los números de WhatsApp." };
  const availableNumbers = numberLookup.data ?? [];
  if (whatsappNumberIds.some((id) => !availableNumbers.some((number) => number.id === id))) {
    return { error: "Uno de los números seleccionados no pertenece a tu empresa." };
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

  const existingAssistant = await admin
    .from("assistants")
    .select("id")
    .eq("company_id", membership.companyId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existingAssistant.error) {
    return { error: "No fue posible validar la configuración del asistente existente." };
  }

  const targetAssistantId = assistantId || existingAssistant.data?.id || "";
  let savedAssistantId = targetAssistantId;

  if (targetAssistantId) {
    const updated = await admin
      .from("assistants")
      .update(values)
      .eq("id", targetAssistantId)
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

  const previousAssignments = await admin
    .from("whatsapp_numbers")
    .update({ assistant_id: null })
    .eq("company_id", membership.companyId)
    .eq("mode", "commercial")
    .eq("assistant_id", savedAssistantId);
  if (previousAssignments.error) {
    return { error: "El asistente se guardó, pero no fue posible actualizar sus canales." };
  }

  if (active && whatsappNumberIds.length) {
    const assignment = await admin
      .from("whatsapp_numbers")
      .update({ assistant_id: savedAssistantId })
      .in("id", whatsappNumberIds)
      .eq("company_id", membership.companyId)
      .eq("mode", "commercial")
      .eq("active", true);
    if (assignment.error) {
      return { error: "El asistente se guardó, pero no fue posible asignarlo a los números." };
    }
  }

  const activation = await admin
    .from("assistants")
    .update({ active: active && whatsappNumberIds.length > 0, updated_at: new Date().toISOString() })
    .eq("id", savedAssistantId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();
  if (activation.error || !activation.data) {
    return { error: "Los números fueron seleccionados, pero no fue posible actualizar el estado del bot." };
  }

  const replacedAssistantIds = [...new Set(
    availableNumbers
      .filter((number) => whatsappNumberIds.includes(number.id) && number.assistant_id && number.assistant_id !== savedAssistantId)
      .map((number) => number.assistant_id as string)
  )];
  for (const replacedId of replacedAssistantIds) {
    const stillAssigned = await admin
      .from("whatsapp_numbers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", membership.companyId)
      .eq("assistant_id", replacedId);
    if ((stillAssigned.count ?? 0) === 0) {
      await admin.from("assistants")
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq("id", replacedId)
        .eq("company_id", membership.companyId);
    }
  }

  await admin.from("audit_events").insert({
    company_id: membership.companyId,
    actor_id: membership.userId,
    action: active ? "assistant.self_service_configured" : "assistant.self_service_paused",
    resource_type: "assistant",
    resource_id: savedAssistantId,
    details: { whatsapp_number_ids: whatsappNumberIds, active },
  });

  revalidatePath("/settings/assistant");
  revalidatePath("/dashboard");
  revalidatePath(`/clients/${membership.companyId}`);
  return {
    success: active
      ? `Bot actualizado y encendido en ${whatsappNumberIds.length} ${whatsappNumberIds.length === 1 ? "número" : "números"}.`
      : "Bot actualizado y apagado. Los mensajes seguirán guardándose sin respuesta automática.",
  };
}
