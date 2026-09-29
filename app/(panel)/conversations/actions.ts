"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

export async function closeConversation(formData: FormData): Promise<void> {
  const conversationId = formData.get("conversation_id");
  if (typeof conversationId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership) return;
  if (!["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))
  ) {
    return;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_conversation", {
    target_conversation_id: conversationId,
  });

  if (error) {
    console.error("Conversation close failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/conversations");
  revalidatePath("/dashboard");
  revalidatePath("/settings/audit");
}