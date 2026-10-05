"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type ModuleStatusState = { error?: string; success?: string };

export async function updateDashboardModuleStatus(
  _previousState: ModuleStatusState,
  formData: FormData
): Promise<ModuleStatusState> {
  const membership = await getCurrentMembership();
  if (!membership || !canManageClientPortfolio(membership.role, membership.isInternal)) {
    return { error: "No tienes permiso para administrar módulos." };
  }

  const moduleId = String(formData.get("module_id") ?? "");
  const activeValue = String(formData.get("active") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(moduleId)) {
    return { error: "El módulo no es válido." };
  }
  if (activeValue !== "true" && activeValue !== "false") {
    return { error: "El estado no es válido." };
  }

  const active = activeValue === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_dashboard_module_status", {
    target_module_id: moduleId,
    target_active: active,
  });
  if (error) {
    console.error("Dashboard module status update failed", { code: error.code, message: error.message });
    return { error: "No fue posible actualizar el módulo." };
  }

  revalidatePath("/settings/modules");
  revalidatePath("/dashboard");
  revalidatePath("/clients");
  return { success: active ? "Módulo activado." : "Módulo desactivado." };
}