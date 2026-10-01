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

  const admin = createAdminClient();
  const result = await admin.rpc("revoke_meta_user_integrations", {
    target_meta_user_id: userId,
  });
  if (result.error) return new Response("Deletion unavailable", { status: 503 });
  return Response.json({ success: true });
}