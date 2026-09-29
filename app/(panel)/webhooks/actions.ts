"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function retryWebhookEvent(formData: FormData) {
  const eventId = formData.get("event_id");

  if (typeof eventId !== "string" || !eventId) {
    return;
  }

  const membership = await getCurrentMembership();
  if (
    !membership ||
    !canManageClientPortfolio(membership.role, membership.isInternal)
  ) {
    return;
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("webhook_events")
    .update({
      status: "pending",
      attempts: 0,
      next_attempt_at: new Date().toISOString(),
      last_error: null,
      processed_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", eventId)
    .in("status", ["failed", "dead"]);

  if (error) {
    console.error("Webhook manual retry failed", {
      code: error.code,
      message: error.message,
    });
    return;
  }

  revalidatePath("/webhooks");
}