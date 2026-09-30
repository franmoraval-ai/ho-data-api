"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export async function deleteNotification(formData: FormData): Promise<void> {
  const notificationId = formData.get("notification_id");
  if (typeof notificationId !== "string") return;

  const membership = await getCurrentMembership();
  if (!membership?.isInternal || !canManageUsers(membership.role)) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_notification", {
    target_notification_id: notificationId,
  });

  if (error) {
    console.error("Notification deletion failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/notifications");
  revalidatePath("/settings/audit");
}