"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

export async function setContactArchived(formData: FormData): Promise<void> {
  const contactId = formData.get("contact_id");
  const archived = formData.get("archived") === "true";
  if (typeof contactId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership) return;
  if (!["owner", "admin", "manager", "agent"].includes(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "crm"))
  ) {
    return;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_contact_archived", {
    target_contact_id: contactId,
    target_archived: archived,
  });

  if (error) {
    console.error("Contact archive update failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/contacts");
  revalidatePath("/settings/audit");
}