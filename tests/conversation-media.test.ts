import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("incoming WhatsApp media identifiers are persisted for secure playback", async () => {
  const [migration, webhook] = await Promise.all([
    readFile("supabase/migrations/202610130011_whatsapp_message_media.sql", "utf8"),
    readFile("app/api/webhook/route.ts", "utf8"),
  ]);
  assert.match(migration, /add column if not exists media_id text/);
  assert.match(migration, /add column if not exists media_mime_type text/);
  assert.match(webhook, /audio\?: \{ id\?: string; mime_type\?: string \}/);
  assert.match(webhook, /video\?: \{ id\?: string; caption\?: string; mime_type\?: string \}/);
  assert.match(webhook, /\.\.\.extractMessageMedia\(message\)/);
});

test("conversation media proxy authorizes the tenant and keeps Meta tokens server-side", async () => {
  const route = await readFile("app/api/messages/[id]/media/route.ts", "utf8");
  assert.match(route, /getCurrentMembership\(\)/);
  assert.match(route, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(route, /getMetaIntegrationAccessToken/);
  assert.match(route, /Authorization: `Bearer \$\{accessToken\}`/);
  assert.match(route, /findWhatsAppMessage/);
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);
  assert.match(route, /searchParams\.get\("download"\) === "1"/);
  assert.match(route, /download \? "attachment" : "inline"/);
  assert.doesNotMatch(route, /NEXT_PUBLIC.*TOKEN/);
});

test("conversation thread renders images, audio, video and documents", async () => {
  const [page, content] = await Promise.all([
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/message-content.tsx", "utf8"),
  ]);
  assert.match(page, /<MessageContent id=\{message\.id\}/);
  assert.match(content, /type === "image"/);
  assert.match(content, /<audio controls/);
  assert.match(content, /<video controls/);
  assert.match(content, /type === "document"/);
  assert.match(content, /\/api\/messages\/\$\{encodeURIComponent\(id\)\}\/media/);
  assert.match(content, /\?download=1/);
  assert.match(content, /Descargar imagen/);
  assert.match(content, /aria-label="Descargar documento"/);
});
