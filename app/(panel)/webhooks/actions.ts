"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function retryWebhookEvent(formData: FormData) {
  const eventId = formData.get("event_id");

  if (typeof eventId !== "string" || !eventId) {
    return;
  }

  const membership = await getCurrentMembership();
  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) {
    return;
  }

  const admin = createAdminClient();
  const { data: event } = await admin
    .from("webhook_events")
    .select("id, partition_key, status")
    .eq("id", eventId)
    .in("status", ["failed", "dead"])
    .maybeSingle();

  if (!event) return;

  if (!membership.isInternal) {
    const phoneNumberId = event.partition_key.split(":")[1];
    if (!phoneNumberId || phoneNumberId === "unknown") return;
    const { data: ownedNumber } = await admin
      .from("whatsapp_numbers")
      .select("id")
      .eq("company_id", membership.companyId)
      .eq("phone_number_id", phoneNumberId)
      .maybeSingle();
    if (!ownedNumber) return;
  }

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
    .eq("id", event.id)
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
