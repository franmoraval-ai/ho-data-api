"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

const stages = [
  "new",
  "qualified",
  "follow_up",
  "demo",
  "proposal",
  "won",
  "lost",
] as const;

export type LeadStage = (typeof stages)[number];
export type LeadUpdateState = { error?: string; success?: string };
export const initialLeadUpdateState: LeadUpdateState = {};

export async function updateLeadStage(
  _previousState: LeadUpdateState,
  formData: FormData
): Promise<LeadUpdateState> {
  const leadId = formData.get("lead_id");
  const stage = formData.get("stage");

  if (
    typeof leadId !== "string" ||
    typeof stage !== "string" ||
    !stages.includes(stage as LeadStage)
  ) {
    return { error: "Datos de oportunidad inválidos." };
  }

  const membership = await getCurrentMembership();
  if (!membership) return { error: "Sesión no válida." };
  if (!["owner", "admin", "manager", "agent"].includes(membership.role)) {
    return { error: "Tu rol no permite cambiar etapas." };
  }
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "crm"))
  ) {
    return { error: "El módulo CRM no está habilitado." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .update({ stage, updated_at: new Date().toISOString() })
    .eq("id", leadId)
    .eq("company_id", membership.companyId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { error: "No se pudo actualizar la oportunidad." };
  }

  revalidatePath("/leads");
  revalidatePath("/prospects");
  revalidatePath("/dashboard");
  return { success: "Etapa actualizada." };
}