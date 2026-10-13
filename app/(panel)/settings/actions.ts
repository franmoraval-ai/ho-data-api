"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type CompanyNameState = { error?: string; success?: string };

export async function updateCompanyName(
  _previousState: CompanyNameState,
  formData: FormData
): Promise<CompanyNameState> {
  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return { error: "No tienes permiso para modificar la empresa." };
  }

  const value = formData.get("company_name");
  const companyName = typeof value === "string" ? value.trim() : "";
  if (companyName.length < 2 || companyName.length > 120) {
    return { error: "El nombre debe tener entre 2 y 120 caracteres." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_company_name", {
    target_company_id: membership.companyId,
    target_name: companyName,
  });

  if (error) {
    return { error: "No se pudo actualizar el nombre de la empresa." };
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { success: "Nombre actualizado." };
}
