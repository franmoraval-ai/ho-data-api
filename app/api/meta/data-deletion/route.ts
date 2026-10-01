import { randomBytes } from "node:crypto";

import { verifyMetaSignedRequest } from "@/lib/meta/embedded-signup";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const appSecret = process.env.META_APP_SECRET ?? process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return new Response("Service unavailable", { status: 503 });

  const form = await request.formData();
  const signedRequest = String(form.get("signed_request") ?? "");
  const payload = verifyMetaSignedRequest(signedRequest, appSecret);
  const userId = typeof payload?.user_id === "string" ? payload.user_id : "";
  if (!/^\d{5,40}$/.test(userId)) {
    return new Response("Invalid signed request", { status: 400 });
  }

  const confirmationCode = randomBytes(16).toString("hex");
  const admin = createAdminClient();
  const result = await admin.rpc("process_meta_data_deletion", {
    target_meta_user_id: userId,
    target_confirmation_code: confirmationCode,
  });
  if (result.error) return new Response("Deletion unavailable", { status: 503 });

  const statusUrl = new URL("/data-deletion", request.url);
  statusUrl.searchParams.set("code", confirmationCode);
  return Response.json({
    url: statusUrl.toString(),
    confirmation_code: confirmationCode,
  });
}