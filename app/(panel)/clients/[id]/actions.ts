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

export type WhatsAppIntegrationState = ConfigurationState & {
  apiKey?: string;
};

function validMetaId(value: string) {
  return /^\d{5,30}$/.test(value);
}

export async function saveWhatsAppNumber(
  _previousState: WhatsAppIntegrationState,
  formData: FormData
): Promise<WhatsAppIntegrationState> {
  const companyId = String(formData.get("company_id") ?? "");
  const phoneNumberId = String(formData.get("phone_number_id") ?? "").trim();
  const wabaId = String(formData.get("waba_id") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim();
  const authorization = await authorizeCompany(companyId);

  if ("error" in authorization) return { error: authorization.error };
  if (!validMetaId(phoneNumberId) || (wabaId && !validMetaId(wabaId))) {
    return { error: "Los identificadores de Meta deben contener solo dígitos." };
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
      mode: "notifications",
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

  const selectedIds = new Set(
    formData.getAll("product_id").filter((value): value is string => typeof value === "string")
  );
  const rows = (products ?? []).map((product) => ({
    company_id: companyId,
    product_id: product.id,
    status: selectedIds.has(product.id) ? "active" : "paused",
  }));

  if (rows.length) {
    const { error } = await supabase
      .from("company_products")
      .upsert(rows, { onConflict: "company_id,product_id" });
    if (error) return { error: "No se pudieron guardar los productos." };
  }

  revalidatePath(`/clients/${companyId}`);
  return { success: "Productos actualizados." };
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