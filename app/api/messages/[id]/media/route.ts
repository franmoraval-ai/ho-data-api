import { getCurrentMembership } from "@/lib/auth";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type StoredPayload = Record<string, unknown>;

function findWhatsAppMessage(value: unknown, messageId: string): StoredPayload | null {
  if (!value || typeof value !== "object") return null;
  if (!Array.isArray(value) && (value as StoredPayload).id === messageId) return value as StoredPayload;
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    const found = findWhatsAppMessage(child, messageId);
    if (found) return found;
  }
  return null;
}

function historicMedia(message: { whatsapp_message_id: string | null; message_type: string | null; raw_payload: unknown }) {
  if (!message.whatsapp_message_id || !message.message_type) return null;
  const stored = findWhatsAppMessage(message.raw_payload, message.whatsapp_message_id);
  const media = stored?.[message.message_type];
  if (!media || typeof media !== "object" || Array.isArray(media)) return null;
  const mediaRecord = media as StoredPayload;
  return {
    id: typeof mediaRecord.id === "string" ? mediaRecord.id : null,
    mimeType: typeof mediaRecord.mime_type === "string" ? mediaRecord.mime_type : null,
    filename: typeof mediaRecord.filename === "string" ? mediaRecord.filename : null,
  };
}

export async function GET(request: Request, context: RouteContext<"/api/messages/[id]/media">) {
  const membership = await getCurrentMembership();
  if (!membership) return new Response("Unauthorized", { status: 401 });
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: message } = await supabase
    .from("messages")
    .select("id, conversation_id, whatsapp_message_id, message_type, media_id, media_mime_type, media_filename, raw_payload")
    .eq("id", id)
    .eq("company_id", membership.companyId)
    .eq("direction", "inbound")
    .maybeSingle();
  if (!message?.conversation_id) return new Response("Not found", { status: 404 });

  const historic = historicMedia(message);
  const mediaId = message.media_id ?? historic?.id;
  if (!mediaId) return new Response("Media unavailable", { status: 404 });

  const { data: conversation } = await supabase
    .from("conversations")
    .select("whatsapp_number_id")
    .eq("id", message.conversation_id)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!conversation?.whatsapp_number_id) return new Response("Channel unavailable", { status: 404 });
  const { data: number } = await supabase
    .from("whatsapp_numbers")
    .select("waba_id")
    .eq("id", conversation.whatsapp_number_id)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!number?.waba_id) return new Response("Integration unavailable", { status: 404 });

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!supabaseUrl || !secretKey || !encryptionKey) return new Response("Media configuration unavailable", { status: 503 });
  const accessToken = await getMetaIntegrationAccessToken({
    companyId: membership.companyId,
    encryptionKey,
    headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}` },
    supabaseUrl,
    wabaId: number.waba_id,
  });
  if (!accessToken) return new Response("Integration token unavailable", { status: 404 });

  const apiVersion = process.env.WHATSAPP_API_VERSION ?? "v23.0";
  const metadataResponse = await fetch(`https://graph.facebook.com/${apiVersion}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!metadataResponse.ok) return new Response("Media expired or unavailable", { status: 404 });
  const metadata = await metadataResponse.json() as { url?: string; mime_type?: string; file_size?: number };
  if (!metadata.url || (metadata.file_size ?? 0) > 25 * 1024 * 1024) return new Response("Media unavailable", { status: 413 });
  const mediaResponse = await fetch(metadata.url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!mediaResponse.ok || !mediaResponse.body) return new Response("Media download failed", { status: 502 });
  const contentType = metadata.mime_type ?? message.media_mime_type ?? historic?.mimeType ?? "application/octet-stream";
  const filename = (message.media_filename ?? historic?.filename ?? `whatsapp-${message.id}`).replace(/[\r\n"\\]/g, "_");
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(mediaResponse.body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
