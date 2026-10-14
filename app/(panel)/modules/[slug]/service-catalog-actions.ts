"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageServiceCatalog } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type ServiceCatalogActionState = { error?: string; success?: string };

async function authorizeCatalog() {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageServiceCatalog(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "servicios"))) return null;
  return membership;
}

function optionalText(value: FormDataEntryValue | null, maximum = 1000) {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned && cleaned.length <= maximum ? cleaned : null;
}

export async function createServiceCategory(
  _state: ServiceCatalogActionState,
  formData: FormData
): Promise<ServiceCatalogActionState> {
  const membership = await authorizeCatalog();
  if (!membership) return { error: "No tienes permiso para gestionar el catálogo." };
  const name = optionalText(formData.get("name"), 120);
  if (!name) return { error: "Ingresa un nombre de categoría válido." };
  const supabase = await createClient();
  const { error } = await supabase.from("service_categories").insert({
    company_id: membership.companyId,
    name,
    description: optionalText(formData.get("description"), 500),
  });
  if (error) return { error: error.code === "23505" ? "Esa categoría ya existe." : "No se pudo crear la categoría." };
  revalidatePath("/modules/services");
  return { success: "Categoría creada." };
}

export async function createBusinessLocation(
  _state: ServiceCatalogActionState,
  formData: FormData
): Promise<ServiceCatalogActionState> {
  const membership = await authorizeCatalog();
  if (!membership) return { error: "No tienes permiso para gestionar sucursales." };
  const name = optionalText(formData.get("name"), 120);
  const opensAt = String(formData.get("opens_at") ?? "08:00");
  const closesAt = String(formData.get("closes_at") ?? "17:00");
  if (!name || !/^\d{2}:\d{2}$/.test(opensAt) || !/^\d{2}:\d{2}$/.test(closesAt) || opensAt >= closesAt) {
    return { error: "Revisa el nombre y el horario de la sucursal." };
  }
  const openingHours = Object.fromEntries(
    ["monday", "tuesday", "wednesday", "thursday", "friday"].map((day) => [day, { opensAt, closesAt }])
  );
  const supabase = await createClient();
  const { error } = await supabase.from("business_locations").insert({
    company_id: membership.companyId,
    name,
    address: optionalText(formData.get("address"), 500),
    phone: optionalText(formData.get("phone"), 40),
    opening_hours: openingHours,
  });
  if (error) return { error: error.code === "23505" ? "Esa sucursal ya existe." : "No se pudo crear la sucursal." };
  revalidatePath("/modules/services");
  return { success: "Sucursal creada con horario de lunes a viernes." };
}

export async function createBusinessService(
  _state: ServiceCatalogActionState,
  formData: FormData
): Promise<ServiceCatalogActionState> {
  const membership = await authorizeCatalog();
  if (!membership) return { error: "No tienes permiso para gestionar servicios." };
  const name = optionalText(formData.get("name"), 160);
  const categoryId = optionalText(formData.get("category_id"), 36);
  const locationId = optionalText(formData.get("location_id"), 36);
  const priceText = String(formData.get("price") ?? "").trim();
  const durationText = String(formData.get("duration_minutes") ?? "").trim();
  const price = priceText ? Number(priceText) : null;
  const durationMinutes = durationText ? Number(durationText) : null;
  if (!name || (price !== null && (!Number.isFinite(price) || price < 0)) ||
      (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440))) {
    return { error: "Revisa el nombre, precio y duración del servicio." };
  }
  const supabase = await createClient();
  const { data: service, error } = await supabase.from("business_services").insert({
    company_id: membership.companyId,
    category_id: categoryId,
    name,
    description: optionalText(formData.get("description"), 1000),
    price,
    currency: "CRC",
    duration_minutes: durationMinutes,
    booking_enabled: formData.get("booking_enabled") === "on",
  }).select("id").single();
  if (error || !service) return { error: error?.code === "23505" ? "Ese servicio ya existe." : "No se pudo crear el servicio." };
  if (locationId) {
    const { error: locationError } = await supabase.from("business_service_locations").insert({
      company_id: membership.companyId,
      service_id: service.id,
      location_id: locationId,
    });
    if (locationError) {
      await supabase.from("business_services").delete().eq("id", service.id).eq("company_id", membership.companyId);
      return { error: "La sucursal seleccionada no es válida." };
    }
  }
  revalidatePath("/modules/services");
  return { success: "Servicio agregado al catálogo." };
}

export async function updateBusinessServiceStatus(
  _state: ServiceCatalogActionState,
  formData: FormData
): Promise<ServiceCatalogActionState> {
  const membership = await authorizeCatalog();
  if (!membership) return { error: "No tienes permiso para gestionar servicios." };
  const serviceId = formData.get("service_id");
  if (typeof serviceId !== "string") return { error: "Servicio inválido." };
  const supabase = await createClient();
  const { data: current } = await supabase.from("business_services").select("active").eq("id", serviceId).eq("company_id", membership.companyId).maybeSingle();
  if (!current) return { error: "El servicio no existe." };
  const { error } = await supabase.from("business_services").update({ active: !current.active, updated_at: new Date().toISOString() }).eq("id", serviceId).eq("company_id", membership.companyId);
  if (error) return { error: "No se pudo actualizar el servicio." };
  revalidatePath("/modules/services");
  return { success: current.active ? "Servicio pausado." : "Servicio activado." };
}
