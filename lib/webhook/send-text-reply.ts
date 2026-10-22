import { markWebhookReplySent } from "@/lib/webhook/inbox";

export async function sendWebhookTextReply(args: {
  accessToken: string | null;
  apiVersion: string;
  companyId: string;
  contactId: string;
  contactName: string | null;
  conversationId: string;
  eventKey: string;
  existingMessageId: string | null;
  headers: Record<string, string>;
  incomingPhoneNumberId: string;
  rawPayload: unknown;
  recipientPhone: string;
  replyText: string;
  supabaseUrl: string;
}) {
  if (!args.accessToken && !args.existingMessageId) {
    throw new Error("WhatsApp access token unavailable for automated reply");
  }
  let messageId = args.existingMessageId;
  let sendResult: unknown = null;

  if (!messageId) {
    const response = await fetch(
      `https://graph.facebook.com/${args.apiVersion}/${args.incomingPhoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${args.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: args.recipientPhone,
          type: "text",
          text: { preview_url: false, body: args.replyText },
        }),
      }
    );
    sendResult = await response.json();
    if (!response.ok) {
      console.error("Automated WhatsApp reply failed", { companyId: args.companyId, sendResult });
      throw new Error(`Automated WhatsApp reply failed with status ${response.status}`);
    }
    if (typeof sendResult === "object" && sendResult !== null && "messages" in sendResult) {
      messageId = (sendResult as { messages?: Array<{ id?: string }> }).messages?.[0]?.id ?? null;
    }
    if (messageId) await markWebhookReplySent(args.eventKey, messageId);
  }

  if (!messageId) throw new Error("Automated WhatsApp reply did not return a message id");
  const saveResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/messages?on_conflict=whatsapp_message_id`,
    {
      method: "POST",
      headers: { ...args.headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({
        company_id: args.companyId,
        contact_id: args.contactId,
        conversation_id: args.conversationId,
        whatsapp_message_id: messageId,
        phone_number: args.recipientPhone,
        contact_name: args.contactName,
        message_type: "text",
        message_text: args.replyText,
        direction: "outbound",
        status: "sent",
        raw_payload: sendResult ?? args.rawPayload,
      }),
    }
  );
  if (!saveResponse.ok) {
    console.error("Outbound message save failed", await saveResponse.text());
    throw new Error(`Outbound WhatsApp message save failed with status ${saveResponse.status}`);
  }
  return true;
}
