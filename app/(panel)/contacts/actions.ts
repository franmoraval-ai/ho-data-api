"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageUsers } from "@/lib/permissions";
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

export async function deleteContactPermanently(formData: FormData): Promise<void> {
  const contactId = formData.get("contact_id");
  if (typeof contactId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership || !canManageUsers(membership.role)) return;
  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "crm"))
  ) {
    return;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_contact_permanently", {
    target_contact_id: contactId,
  });

  if (error) {
    console.error("Permanent contact deletion failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/contacts");
  revalidatePath("/leads");
  revalidatePath("/prospects");
  revalidatePath("/conversations");
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/settings/audit");
}