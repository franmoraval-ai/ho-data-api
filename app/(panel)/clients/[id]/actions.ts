"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type ConfigurationState = {
  error?: string;
  success?: string;
};

export type ClientProfileState = ConfigurationState;

export type WhatsAppIntegrationState = ConfigurationState & {
  apiKey?: string;
};

function validMetaId(value: string) {
  return /^\d{5,30}$/.test(value);
}

function optionalFormValue(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? "").trim();
  return value || null;
}

export async function saveClientProfile(
  _previousState: ClientProfileState,
  formData: FormData
): Promise<ClientProfileState> {
  const authorization = await authorizeCompany(formData.get("company_id"));
  if ("error" in authorization) return { error: authorization.error };

  const name = String(formData.get("name") ?? "").trim();
  const primaryContactName = optionalFormValue(formData, "primary_contact_name");
  const primaryContactEmail = optionalFormValue(formData, "primary_contact_email");
  const primaryContactPhone = optionalFormValue(formData, "primary_contact_phone");
  const startedAt = optionalFormValue(formData, "started_at");
  const nextRenewalAt = optionalFormValue(formData, "next_renewal_at");
  const notes = optionalFormValue(formData, "notes");

  if (!name) {
    return { error: "Ingresa el nombre del cliente." };
  }
  if (
    name.length > 160 ||
    (primaryContactName?.length ?? 0) > 160 ||
    (primaryContactEmail?.length ?? 0) > 254 ||
    (primaryContactPhone?.length ?? 0) > 40 ||
    (notes?.length ?? 0) > 4000
  ) {
    return { error: "Revisa la longitud de los datos ingresados." };
  }
  if (primaryContactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primaryContactEmail)) {
    return { error: "Ingresa un correo electrónico válido." };
  }
  if (startedAt && nextRenewalAt && nextRenewalAt < startedAt) {
    return { error: "La renovación no puede ser anterior al inicio del servicio." };
  }

  const admin = createAdminClient();
  const updated = await admin
    .from("companies")
    .update({
      name,
      primary_contact_name: primaryContactName,
      primary_contact_email: primaryContactEmail,
      primary_contact_phone: primaryContactPhone,
      started_at: startedAt,
      next_renewal_at: nextRenewalAt,
      notes,
    })
    .eq("id", authorization.companyId)
    .eq("is_internal", false)
    .select("id")
    .maybeSingle();

  if (updated.error || !updated.data) {
    return { error: "No fue posible actualizar la ficha del cliente." };
  }

  await admin.from("audit_events").insert({
    company_id: authorization.companyId,
    actor_id: authorization.membership.userId,
    action: "company.profile_updated",
    resource_type: "company",
    resource_id: authorization.companyId,
    details: {},
  });

  revalidatePath(`/clients/${authorization.companyId}`);
  revalidatePath("/clients");
  return { success: "Ficha del cliente actualizada." };
}

export async function saveWhatsAppNumber(
  _previousState: WhatsAppIntegrationState,
  formData: FormData
): Promise<WhatsAppIntegrationState> {
  const companyId = String(formData.get("company_id") ?? "");
  const phoneNumberId = String(formData.get("phone_number_id") ?? "").trim();
  const wabaId = String(formData.get("waba_id") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim();
  const mode = String(formData.get("mode") ?? "commercial");
  const authorization = await authorizeCompany(companyId);

  if ("error" in authorization) return { error: authorization.error };
  if (!validMetaId(phoneNumberId) || (wabaId && !validMetaId(wabaId))) {
    return { error: "Los identificadores de Meta deben contener solo dígitos." };
  }
  if (!(["commercial", "notifications"] as const).includes(mode as "commercial" | "notifications")) {
    return { error: "Selecciona un uso válido para el canal." };
  }
  if (label.length > 120) return { error: "El nombre supera 120 caracteres." };

  const admin = createAdminClient();
  const existing = await admin
    .from("whatsapp_numbers")
    .select("id, company_id")
    .eq("phone_number_id", phoneNumberId)
    .maybeSingle();
  if (existing.error) return { error: "No fue posible validar el número." };
  if (existing.data && existing.data.company_id !== companyId) {
    return { error: "Ese número ya pertenece a otro cliente." };
  }

  const saved = await admin
    .from("whatsapp_numbers")
    .upsert({
      company_id: companyId,
      phone_number_id: phoneNumberId,
      waba_id: wabaId || null,
      label: label || null,
      mode,
      active: true,
    }, { onConflict: "phone_number_id" })
    .select("id")
    .single();
  if (saved.error) return { error: "No fue posible guardar el número." };

  await admin.from("audit_events").insert({
    company_id: companyId,
    actor_id: authorization.membership.userId,
    action: "whatsapp_number.upserted",
    resource_type: "whatsapp_number",
    resource_id: saved.data.id,
    details: { phone_number_id: phoneNumberId, waba_id: wabaId || null },
  });
  revalidatePath(`/clients/${companyId}`);
  return { success: "Número de WhatsApp guardado." };
}

export async function rotateWhatsAppIntegrationKey(
  _previousState: WhatsAppIntegrationState,
  formData: FormData
): Promise<WhatsAppIntegrationState> {
  const companyId = String(formData.get("company_id") ?? "");
  const whatsappNumberId = String(formData.get("whatsapp_number_id") ?? "");
  const authorization = await authorizeCompany(companyId);
  if ("error" in authorization) return { error: authorization.error };

  const admin = createAdminClient();
  const number = await admin
    .from("whatsapp_numbers")
    .select("id")
    .eq("id", whatsappNumberId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (number.error || !number.data) return { error: "Número no disponible." };

  const apiKey = `hon_${randomBytes(24).toString("base64url")}`;
  const keyHash = createHash("sha256").update(apiKey).digest("hex");
  const saved = await admin.from("whatsapp_notification_integrations").upsert({
    company_id: companyId,
    whatsapp_number_id: whatsappNumberId,
    key_hash: keyHash,
    key_hint: apiKey.slice(-8),
    active: true,
    rotated_at: new Date().toISOString(),
  }, { onConflict: "whatsapp_number_id" });
  if (saved.error) return { error: "No fue posible rotar la credencial." };

  await admin.from("audit_events").insert({
    company_id: companyId,
    actor_id: authorization.membership.userId,
    action: "whatsapp_integration.key_rotated",
    resource_type: "whatsapp_number",
    resource_id: whatsappNumberId,
    details: { key_hint: apiKey.slice(-8) },
  });
  revalidatePath(`/clients/${companyId}`);
  return { success: "Clave generada. Se mostrará una sola vez.", apiKey };
}

export async function setWhatsAppIntegrationActive(
  _previousState: WhatsAppIntegrationState,
  formData: FormData
): Promise<WhatsAppIntegrationState> {
  const companyId = String(formData.get("company_id") ?? "");
  const whatsappNumberId = String(formData.get("whatsapp_number_id") ?? "");
  const active = formData.get("active") === "true";
  const authorization = await authorizeCompany(companyId);
  if ("error" in authorization) return { error: authorization.error };

  const admin = createAdminClient();
  const updated = await admin
    .from("whatsapp_notification_integrations")
    .update({ active })
    .eq("company_id", companyId)
    .eq("whatsapp_number_id", whatsappNumberId)
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) return { error: "Credencial no disponible." };

  await admin.from("audit_events").insert({
    company_id: companyId,
    actor_id: authorization.membership.userId,
    action: active ? "whatsapp_integration.activated" : "whatsapp_integration.revoked",
    resource_type: "whatsapp_number",
    resource_id: whatsappNumberId,
    details: {},
  });
  revalidatePath(`/clients/${companyId}`);
  return { success: active ? "Credencial activada." : "Credencial revocada." };
}

export async function saveAssistantConfiguration(
  _previousState: ConfigurationState,
  formData: FormData
): Promise<ConfigurationState> {
  const authorization = await authorizeCompany(formData.get("company_id"));
  if ("error" in authorization) return { error: authorization.error };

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

  if (active && !whatsappNumberIds.length) return { error: "Selecciona al menos un número." };
  if (!name || name.length > 120 || !area || area.length > 120) {
    return { error: "Nombre y área son obligatorios y admiten hasta 120 caracteres." };
  }
  if (systemPrompt.length < 20 || systemPrompt.length > 12000) {
    return { error: "Las instrucciones deben contener entre 20 y 12.000 caracteres." };
  }
  if ((welcomeMessage?.length ?? 0) > 2000 || (fallbackMessage?.length ?? 0) > 2000) {
    return { error: "Los mensajes automáticos admiten hasta 2.000 caracteres." };
  }

  const admin = createAdminClient();
  const numberLookup = await admin.from("whatsapp_numbers")
    .select("id, assistant_id")
    .eq("company_id", authorization.companyId)
    .eq("mode", "commercial")
    .eq("active", true);
  if (numberLookup.error) return { error: "No fue posible validar los números." };
  const availableNumbers = numberLookup.data ?? [];
  if (whatsappNumberIds.some((id) => !availableNumbers.some((number) => number.id === id))) {
    return { error: "Uno de los números seleccionados no está disponible." };
  }

  const assistantValues = {
    name,
    area,
    system_prompt: systemPrompt,
    welcome_message: welcomeMessage,
    fallback_message: fallbackMessage,
    active: false,
    updated_at: new Date().toISOString(),
  };

  const existingAssistant = await admin
    .from("assistants")
    .select("id")
    .eq("company_id", authorization.companyId)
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
      .update(assistantValues)
      .eq("id", targetAssistantId)
      .eq("company_id", authorization.companyId)
      .select("id")
      .maybeSingle();
    if (updated.error || !updated.data) {
      return { error: "No fue posible actualizar el asistente." };
    }
    savedAssistantId = updated.data.id;
  } else {
    const created = await admin.from("assistants")
      .insert({ company_id: authorization.companyId, ...assistantValues })
      .select("id").single();
    if (created.error || !created.data) return { error: "No fue posible crear el asistente." };
    savedAssistantId = created.data.id;
  }

  const cleared = await admin.from("whatsapp_numbers").update({ assistant_id: null })
    .eq("company_id", authorization.companyId).eq("mode", "commercial")
    .eq("assistant_id", savedAssistantId);
  if (cleared.error) return { error: "No fue posible actualizar los canales del bot." };

  if (active && whatsappNumberIds.length) {
    const assignment = await admin.from("whatsapp_numbers")
      .update({ assistant_id: savedAssistantId })
      .in("id", whatsappNumberIds)
      .eq("company_id", authorization.companyId)
      .eq("mode", "commercial")
      .eq("active", true);
    if (assignment.error) return { error: "No fue posible asignar el bot a los números." };
  }

  const activation = await admin.from("assistants")
    .update({ active: active && whatsappNumberIds.length > 0, updated_at: new Date().toISOString() })
    .eq("id", savedAssistantId).eq("company_id", authorization.companyId)
    .select("id").maybeSingle();
  if (activation.error || !activation.data) return { error: "No fue posible actualizar el estado del bot." };

  const replacedAssistantIds = [...new Set(
    availableNumbers
      .filter((number) => whatsappNumberIds.includes(number.id) && number.assistant_id && number.assistant_id !== savedAssistantId)
      .map((number) => number.assistant_id as string)
  )];
  for (const replacedId of replacedAssistantIds) {
    const stillAssigned = await admin.from("whatsapp_numbers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", authorization.companyId)
      .eq("assistant_id", replacedId);
    if ((stillAssigned.count ?? 0) === 0) {
      await admin.from("assistants").update({ active: false, updated_at: new Date().toISOString() })
        .eq("id", replacedId).eq("company_id", authorization.companyId);
    }
  }

  await admin.from("audit_events").insert({
    company_id: authorization.companyId,
    actor_id: authorization.membership.userId,
    action: active ? "assistant.configured" : "assistant.paused",
    resource_type: "assistant",
    resource_id: savedAssistantId,
    details: { whatsapp_number_ids: whatsappNumberIds, active },
  });

  revalidatePath(`/clients/${authorization.companyId}`);
  return {
    success: active
      ? `Bot actualizado y encendido en ${whatsappNumberIds.length} ${whatsappNumberIds.length === 1 ? "número" : "números"}.`
      : "Bot actualizado y apagado.",
  };
}

const companyLifecycles = ["customer", "paused", "churned"] as const;

async function authorizeCompany(companyId: FormDataEntryValue | null) {
  if (typeof companyId !== "string" || !companyId) {
    return { error: "Cliente inválido." } as const;
  }

  const membership = await getCurrentMembership();
  if (!membership || !canManageClients(membership)) {
    return { error: "No tienes permiso para configurar clientes." } as const;
  }

  const supabase = await createClient();
  const { data: company } = await supabase
    .from("companies")
    .select("id")
    .eq("id", companyId)
    .eq("is_internal", false)
    .maybeSingle();

  if (!company) {
    return { error: "El cliente no existe o no está disponible." } as const;
  }

  return { companyId, membership, supabase } as const;
}

export async function saveCompanyProducts(
  _previousState: ConfigurationState,
  formData: FormData
): Promise<ConfigurationState> {
  const authorization = await authorizeCompany(formData.get("company_id"));
  if ("error" in authorization) return { error: authorization.error };

  const { companyId, supabase } = authorization;
  const { data: products, error: catalogError } = await supabase
    .from("products")
    .select("id")
    .eq("active", true);

  if (catalogError) return { error: "No se pudo cargar el catálogo." };

  const allowedStatuses = ["active", "paused", "cancelled", "expired"] as const;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  try {
    const subscriptions = (products ?? []).map((product) => {
      const status = String(formData.get(`status_${product.id}`) ?? "");
      const startedAt = optionalFormValue(formData, `started_at_${product.id}`);
      const endsAt = optionalFormValue(formData, `ends_at_${product.id}`);
      if (!allowedStatuses.includes(status as (typeof allowedStatuses)[number])) throw new Error("invalid_status");
      if ((startedAt && !datePattern.test(startedAt)) || (endsAt && !datePattern.test(endsAt))) throw new Error("invalid_date");
      if (startedAt && endsAt && endsAt < startedAt) throw new Error("invalid_range");
      if (status === "expired" && !endsAt) throw new Error("missing_end_date");
      return { product_id: product.id, status, started_at: startedAt, ends_at: endsAt };
    });
    const { error } = await supabase.rpc("save_company_product_subscriptions", {
      target_company_id: companyId,
      target_subscriptions: subscriptions,
    });
    if (error) return { error: "No se pudieron guardar las suscripciones." };
  } catch {
    return { error: "Revisa los estados y las fechas de contratación." };
  }

  revalidatePath(`/clients/${companyId}`);
  return { success: "Suscripciones actualizadas." };
}

export async function saveCompanyModules(
  _previousState: ConfigurationState,
  formData: FormData
): Promise<ConfigurationState> {
  const authorization = await authorizeCompany(formData.get("company_id"));
  if ("error" in authorization) return { error: authorization.error };

  const { companyId, supabase } = authorization;
  const { data: modules, error: catalogError } = await supabase
    .from("dashboard_modules")
    .select("id")
    .eq("active", true);

  if (catalogError) return { error: "No se pudo cargar el catálogo." };

  const enabledIds = new Set(
    formData.getAll("module_id").filter((value): value is string => typeof value === "string")
  );

  try {
    const rows = (modules ?? []).map((module, index) => {
      const rawPosition = formData.get(`position_${module.id}`);
      const rawConfig = formData.get(`config_${module.id}`);
      const position = typeof rawPosition === "string" ? Number(rawPosition) : index;
      const config = typeof rawConfig === "string" && rawConfig.trim()
        ? JSON.parse(rawConfig)
        : {};

      if (!Number.isInteger(position) || position < 0) {
        throw new Error("invalid_position");
      }
      if (!config || Array.isArray(config) || typeof config !== "object") {
        throw new Error("invalid_config");
      }

      return {
        company_id: companyId,
        dashboard_module_id: module.id,
        enabled: enabledIds.has(module.id),
        position,
        config,
      };
    });

    if (rows.length) {
      const { error } = await supabase
        .from("company_dashboard_modules")
        .upsert(rows, { onConflict: "company_id,dashboard_module_id" });
      if (error) return { error: "No se pudieron guardar los módulos." };
    }
  } catch {
    return { error: "Revisa el orden y el JSON de configuración." };
  }

  revalidatePath(`/clients/${companyId}`);
  revalidatePath("/dashboard");
  return { success: "Dashboard actualizado." };
}

export async function setCompanyLifecycle(formData: FormData): Promise<void> {
  const companyId = formData.get("company_id");
  const lifecycle = formData.get("lifecycle");
  if (
    typeof companyId !== "string" ||
    typeof lifecycle !== "string" ||
    !companyLifecycles.includes(lifecycle as (typeof companyLifecycles)[number])
  ) {
    return;
  }

  const authorization = await authorizeCompany(companyId);
  if ("error" in authorization) return;

  const { error } = await authorization.supabase.rpc("set_company_lifecycle", {
    target_company_id: companyId,
    target_lifecycle: lifecycle,
  });

  if (error) {
    console.error("Company lifecycle update failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${companyId}`);
  revalidatePath("/dashboard");
  revalidatePath("/settings/audit");
}

export async function enableOperatorClientAccess(
  _previousState: ConfigurationState,
  formData: FormData
): Promise<ConfigurationState> {
  const authorization = await authorizeCompany(formData.get("company_id"));
  if ("error" in authorization) return { error: authorization.error };

  const { companyId, membership } = authorization;
  const role = membership.role === "owner" ? "owner" : "admin";
  const admin = createAdminClient();

  const saveMember = await admin
    .from("company_members")
    .upsert(
      {
        company_id: companyId,
        user_id: membership.userId,
        role,
        active: true,
      },
      { onConflict: "company_id,user_id" }
    )
    .select("user_id")
    .maybeSingle();

  if (saveMember.error || !saveMember.data) {
    return { error: "No fue posible habilitar tu acceso a este cliente." };
  }

  await admin.from("audit_events").insert({
    company_id: companyId,
    actor_id: membership.userId,
    action: "company_member.operator_access_enabled",
    resource_type: "company_member",
    resource_id: membership.userId,
    details: { role },
  });

  revalidatePath(`/clients/${companyId}`);
  revalidatePath("/settings/users");
  revalidatePath("/", "layout");

  return {
    success: "Tu acceso a la empresa quedó habilitado. Ahora puedes cambiarte a esa empresa e invitar usuarios.",
  };
}