"use server";

import { revalidatePath } from "next/cache";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ConfigurationState = {
  error?: string;
  success?: string;
};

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

  return { companyId, supabase } as const;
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