import { after } from "next/server";

import { handleBookingWhatsAppIntake } from "@/lib/booking/whatsapp-service";
import { storeWhatsAppCaseMedia } from "@/lib/cases/whatsapp-media";
import { ensureWhatsAppCase } from "@/lib/cases/whatsapp-case-service";
import {
  getNextWhatsAppCaseRequirement,
  isValidSinpeReceiptMessage,
} from "@/lib/cases/whatsapp-intake";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { processRecruitmentDocumentRequests } from "@/lib/recruitment/document-request-outbox";
import { extractCandidateNameFromMessages, splitCandidateName } from "@/lib/recruitment/candidate-name";
import { handleRecruitmentWhatsAppIntake } from "@/lib/recruitment/whatsapp-service";
import {
  claimPendingWebhookEvents,
  claimWebhookEvent,
  completeWebhookEvent,
  createWebhookEventKey,
  enqueueWebhookEvent,
  hasValidCronAuthorization,
  markWebhookReplySent,
  type WebhookEvent,
} from "@/lib/webhook/inbox";
import { splitWhatsAppWebhookEvents } from "@/lib/webhook/events";
import { sendWebhookTextReply } from "@/lib/webhook/send-text-reply";
import { hasValidWebhookSignature } from "@/lib/webhook/signature";

export const maxDuration = 60;

type WhatsAppMessage = {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  image?: { id?: string; caption?: string; mime_type?: string };
  document?: { id?: string; caption?: string; filename?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
  video?: { id?: string; caption?: string; mime_type?: string };
  sticker?: { id?: string; mime_type?: string };
  system?: { body?: string; type?: string };
};

type WhatsAppMessageEcho = WhatsAppMessage & {
  to?: string;
  timestamp?: string;
};

type WhatsAppStatus = {
  id?: string;
  status?: string;
  timestamp?: string;
  errors?: Array<{
    code?: number;
    title?: string;
    message?: string;
    error_data?: { details?: string };
  }>;
};

type WhatsAppWebhookBody = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: WhatsAppMessage[];
        message_echoes?: WhatsAppMessageEcho[];
        statuses?: WhatsAppStatus[];
        metadata?: {
          phone_number_id?: string;
        };
        contacts?: Array<{
          profile?: { name?: string };
        }>;
      };
    }>;
  }>;
};

type AssistantConfig = {
  id?: string;
  name?: string;
  system_prompt?: string;
  welcome_message?: string;
  fallback_message?: string;
};

type HistoryMessage = {
  direction?: string;
  message_text?: string | null;
  created_at?: string;
};

type LeadRecord = {
  id?: string;
  business_name?: string | null;
  contact_person?: string | null;
  need_summary?: string | null;
  current_system?: string | null;
  company_size?: string | null;
  interest?: string | null;
  stage?: string;
  qualified?: boolean;
  human_followup?: boolean;
  notes?: string | null;
};

type SalesAIResult = {
  reply_text: string;
  business_name: string | null;
  contact_person: string | null;
  need_summary: string | null;
  current_system: string | null;
  company_size: string | null;
  interest: string | null;
  stage:
    | "new"
    | "qualified"
    | "follow_up"
    | "demo"
    | "proposal"
    | "won"
    | "lost";
  qualified: boolean;
  human_followup: boolean;
  notes: string | null;
};

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
  error?: {
    message?: string;
  };
};

type WebhookProcessingContext = {
  eventKey: string;
  isRetry: boolean;
  replyMessageId: string | null;
};

function extractMessageText(message: WhatsAppMessage) {
  switch (message.type) {
    case "text":
      return message.text?.body ?? null;

    case "button":
      return message.button?.text ?? null;

    case "interactive":
      return (
        message.interactive?.button_reply?.title ??
        message.interactive?.list_reply?.title ??
        null
      );

    case "image":
      return message.image?.caption ?? null;

    case "document":
      return message.document?.caption ?? null;

    case "system":
      return message.system?.body ?? null;

    default:
      return null;
  }
}

function extractMessageMedia(message: WhatsAppMessage) {
  const media = message.image ?? message.document ?? message.audio ?? message.video ?? message.sticker;
  return {
    media_id: media?.id ?? null,
    media_mime_type: media?.mime_type ?? null,
    media_filename: message.document?.filename ?? null,
  };
}

function extractOpenAIText(data: OpenAIResponse) {
  if (
    typeof data.output_text === "string" &&
    data.output_text.trim()
  ) {
    return data.output_text.trim();
  }

  for (const item of data.output ?? []) {
    for (const content of item.content ?? []) {
      if (
        content.type === "output_text" &&
        typeof content.text === "string" &&
        content.text.trim()
      ) {
        return content.text.trim();
      }
    }
  }

  return null;
}

function requestsHumanSupport(text?: string | null) {
  const normalized = (text ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /\b(hablar|comunicarme|contactar|atencion)\b.*\b(persona|humano|asesor|agente|representante)\b/.test(normalized) ||
    /\b(persona|humano|asesor|agente|representante)\b.*\b(hablar|ayuda|atencion)\b/.test(normalized);
}

function detectPricingQuestion(text?: string | null) {
  const normalized = (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  return (
    normalized.includes("precio") ||
    normalized.includes("costo") ||
    normalized.includes("cuanto cuesta") ||
    normalized.includes("cuanto vale") ||
    normalized.includes("que vale")
  );
}

function detectExplicitSalesIntent(text?: string | null) {
  const normalized = (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    normalized.includes("demo") ||
    normalized.includes("demostracion") ||
    normalized.includes("ver una demostracion") ||
    normalized.includes("quiero ver como funciona") ||
    normalized.includes("me gustaria ver una demostracion")
  ) {
    return {
      stage: "demo",
      humanFollowup: true,
      qualified: true,
    };
  }

  if (
    normalized.includes("cotizacion") ||
    normalized.includes("cotizar") ||
    normalized.includes("propuesta") ||
    normalized.includes("presupuesto")
  ) {
    return {
      stage: "proposal",
      humanFollowup: true,
      qualified: true,
    };
  }

  if (
    normalized.includes("hablar con alguien") ||
    normalized.includes("hablar con una persona") ||
    normalized.includes("reunion") ||
    normalized.includes("reunirnos") ||
    normalized.includes("contactenme") ||
    normalized.includes("contactarme")
  ) {
    return {
      stage: "follow_up",
      humanFollowup: true,
      qualified: true,
    };
  }

  return null;
}

function chooseStage(
  currentStage?: string,
  proposedStage?: string
) {
  const stages = [
    "new",
    "qualified",
    "follow_up",
    "demo",
    "proposal",
    "won",
  ];

  if (!currentStage) {
    return proposedStage ?? "new";
  }

  if (
    currentStage === "won" ||
    currentStage === "lost"
  ) {
    return currentStage;
  }

  if (proposedStage === "lost") {
    return "lost";
  }

  if (proposedStage === "won") {
    return "won";
  }

  const currentIndex =
    stages.indexOf(currentStage);

  const proposedIndex =
    stages.indexOf(proposedStage ?? "new");

  if (proposedIndex > currentIndex) {
    return proposedStage;
  }

  return currentStage;
}

async function processWhatsAppMessageEcho(options: {
  body: WhatsAppWebhookBody;
  echo: WhatsAppMessageEcho;
  incomingPhoneNumberId: string;
  supabaseHeaders: Record<string, string>;
  supabaseUrl: string;
}) {
  const { body, echo, incomingPhoneNumberId, supabaseHeaders, supabaseUrl } = options;
  if (!echo.id || !echo.to) {
    return Response.json({ received: true, ignored: true, reason: "invalid message echo" }, { status: 200 });
  }

  const channelResponse = await fetch(
    `${supabaseUrl}/rest/v1/whatsapp_numbers?phone_number_id=eq.${encodeURIComponent(incomingPhoneNumberId)}&active=eq.true&select=id,company_id,recruitment_company_id&limit=1`,
    { headers: supabaseHeaders }
  );
  if (!channelResponse.ok) {
    return Response.json({ received: false, error: "WhatsApp number lookup failed" }, { status: 500 });
  }
  const channel = (await channelResponse.json())?.[0];
  if (!channel) {
    return Response.json({ received: true, ignored: true, reason: "company not found" }, { status: 200 });
  }

  const companyId = channel.recruitment_company_id ?? channel.company_id;
  const contactLookup = await fetch(
    `${supabaseUrl}/rest/v1/contacts?company_id=eq.${encodeURIComponent(companyId)}&phone_number=eq.${encodeURIComponent(echo.to)}&select=id,name&limit=1`,
    { headers: supabaseHeaders }
  );
  if (!contactLookup.ok) {
    return Response.json({ received: false, error: "Echo contact lookup failed" }, { status: 500 });
  }
  let contact = (await contactLookup.json())?.[0];

  if (!contact) {
    const contactCreate = await fetch(`${supabaseUrl}/rest/v1/contacts`, {
      method: "POST",
      headers: { ...supabaseHeaders, Prefer: "return=representation" },
      body: JSON.stringify({
        company_id: companyId,
        phone_number: echo.to,
        name: null,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!contactCreate.ok) {
      return Response.json({ received: false, error: "Echo contact create failed" }, { status: 500 });
    }
    contact = (await contactCreate.json())?.[0];
  }
  if (!contact?.id) {
    return Response.json({ received: false, error: "Echo contact ID missing" }, { status: 500 });
  }

  const echoDate = echo.timestamp ? new Date(Number(echo.timestamp) * 1000) : new Date();
  const messageAt = Number.isNaN(echoDate.getTime()) ? new Date().toISOString() : echoDate.toISOString();
  const conversationLookup = await fetch(
    `${supabaseUrl}/rest/v1/conversations?company_id=eq.${encodeURIComponent(companyId)}&contact_id=eq.${encodeURIComponent(contact.id)}&whatsapp_number_id=eq.${encodeURIComponent(channel.id)}&is_active=eq.true&select=id&order=updated_at.desc&limit=1`,
    { headers: supabaseHeaders }
  );
  if (!conversationLookup.ok) {
    return Response.json({ received: false, error: "Echo conversation lookup failed" }, { status: 500 });
  }
  let conversationId = (await conversationLookup.json())?.[0]?.id ?? null;

  if (!conversationId) {
    const conversationCreate = await fetch(`${supabaseUrl}/rest/v1/conversations`, {
      method: "POST",
      headers: { ...supabaseHeaders, Prefer: "return=representation" },
      body: JSON.stringify({
        company_id: companyId,
        contact_id: contact.id,
        whatsapp_number_id: channel.id,
        status: "open",
        is_active: true,
        automation_paused: true,
        automation_paused_at: messageAt,
        automation_paused_by: null,
        last_message_at: messageAt,
        updated_at: messageAt,
      }),
    });
    if (!conversationCreate.ok) {
      return Response.json({ received: false, error: "Echo conversation create failed" }, { status: 500 });
    }
    conversationId = (await conversationCreate.json())?.[0]?.id ?? null;
  } else {
    await fetch(
      `${supabaseUrl}/rest/v1/conversations?id=eq.${encodeURIComponent(conversationId)}&company_id=eq.${encodeURIComponent(companyId)}`,
      {
        method: "PATCH",
        headers: { ...supabaseHeaders, Prefer: "return=minimal" },
        body: JSON.stringify({
          automation_paused: true,
          automation_paused_at: messageAt,
          automation_paused_by: null,
          last_message_at: messageAt,
          updated_at: messageAt,
        }),
      }
    );
  }
  if (!conversationId) {
    return Response.json({ received: false, error: "Echo conversation ID missing" }, { status: 500 });
  }

  const messageResponse = await fetch(
    `${supabaseUrl}/rest/v1/messages?on_conflict=whatsapp_message_id`,
    {
      method: "POST",
      headers: { ...supabaseHeaders, Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({
        company_id: companyId,
        contact_id: contact.id,
        conversation_id: conversationId,
        whatsapp_message_id: echo.id,
        phone_number: echo.to,
        contact_name: contact.name ?? null,
        message_type: echo.type ?? null,
        message_text: extractMessageText(echo),
        direction: "outbound",
        status: "sent",
        ...extractMessageMedia(echo),
        raw_payload: body,
        created_at: messageAt,
      }),
    }
  );
  if (!messageResponse.ok) {
    return Response.json({ received: false, error: "Echo message save failed" }, { status: 500 });
  }

  return Response.json({
    received: true,
    saved: true,
    reply_sent: false,
    message_echo: true,
    automation_paused: true,
  }, { status: 200 });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    token === process.env.WEBHOOK_VERIFY_TOKEN &&
    challenge
  ) {
    return new Response(challenge, {
      status: 200,
      headers: {
        "Content-Type": "text/plain",
      },
    });
  }

  return new Response("Forbidden", {
    status: 403,
  });
}

export async function POST(request: Request) {
  try {
    const appSecret =
      process.env.WHATSAPP_APP_SECRET;

    if (!appSecret) {
      console.error(
        "Falta WHATSAPP_APP_SECRET"
      );

      return Response.json(
        {
          received: false,
          error:
            "Webhook signature config missing",
        },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get(
      "x-hub-signature-256"
    );

    if (
      !hasValidWebhookSignature(
        rawBody,
        signature,
        appSecret
      )
    ) {
      console.warn("Firma de webhook inválida", {
        signaturePresent: Boolean(signature),
        signatureFormat: signature?.startsWith("sha256=") ?? false,
        signatureLength: signature?.length ?? 0,
      });

      return new Response("Unauthorized", {
        status: 401,
      });
    }

    const body = JSON.parse(rawBody) as WhatsAppWebhookBody;
    const webhookEvents = splitWhatsAppWebhookEvents(body);
    const queuedEvents = webhookEvents.map((event) => {
      const eventBody = JSON.stringify(event.payload);
      return {
        ...event,
        eventKey: createWebhookEventKey(eventBody, event.messageId),
      };
    });

    try {
      for (const event of queuedEvents) {
        await enqueueWebhookEvent(event.eventKey, event.payload, event.partitionKey);
      }
    } catch (error) {
      console.error(
        "No se pudo persistir el webhook:",
        error
      );

      return Response.json(
        {
          received: false,
          error: "Webhook persistence unavailable",
        },
        { status: 503 }
      );
    }

    after(async () => {
      await Promise.all(
        queuedEvents.map((event) => processQueuedWebhookEvent(event.eventKey))
      );
    });

    return Response.json(
      { received: true, queued: queuedEvents.length },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "Webhook inválido:",
      error
    );

    return Response.json(
      { received: false },
      { status: 400 }
    );
  }
}

export async function PUT(request: Request) {
  if (
    !hasValidCronAuthorization(
      request.headers.get("authorization")
    )
  ) {
    return new Response("Unauthorized", {
      status: 401,
    });
  }

  try {
    const events = await claimPendingWebhookEvents(10);
    const results = await Promise.all(
      events.map(processClaimedWebhookEvent)
    );
    const documentRequests = await processRecruitmentDocumentRequests(10);

    return Response.json({
      claimed: events.length,
      processed: results.filter(Boolean).length,
      failed: results.filter((result) => !result).length,
      document_requests: documentRequests,
    });
  } catch (error) {
    console.error(
      "No se pudieron reclamar webhooks pendientes:",
      error
    );

    return Response.json(
      { error: "Webhook retry unavailable" },
      { status: 503 }
    );
  }
}

async function processQueuedWebhookEvent(eventKey: string) {
  try {
    const event = await claimWebhookEvent(eventKey);
    return event ? processClaimedWebhookEvent(event) : true;
  } catch (error) {
    console.error(
      "No se pudo reclamar el webhook:",
      error
    );
    return false;
  }
}

async function processClaimedWebhookEvent(event: WebhookEvent) {
  try {
    const result = await processWebhook(
      event.payload as WhatsAppWebhookBody,
      {
        eventKey: event.event_key,
        isRetry: event.attempts > 1,
        replyMessageId: event.reply_message_id,
      }
    );

    if (!result.ok) {
      throw new Error(
        `Webhook processing returned ${result.status}`
      );
    }

    await completeWebhookEvent(event.event_key, null);
    return true;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown webhook processing error";

    console.error("Procesamiento de webhook fallido:", {
      eventKey: event.event_key,
      attempt: event.attempts,
      message,
    });

    try {
      await completeWebhookEvent(event.event_key, message);
    } catch (completionError) {
      console.error(
        "No se pudo registrar el fallo del webhook:",
        completionError
      );
    }

    return false;
  }
}

async function processWebhook(
  body: WhatsAppWebhookBody,
  context: WebhookProcessingContext
) {
  try {

    const change =
      body?.entry?.[0]?.changes?.[0];

    const value = change?.value;

    const message: WhatsAppMessage | undefined =
      value?.messages?.[0];

    const messageEcho = value?.message_echoes?.[0];
    const statuses = value?.statuses ?? [];

    if ((!message?.id || !message.from) && !messageEcho?.id && statuses.length === 0) {
      return Response.json(
        {
          received: true,
          ignored: true,
        },
        { status: 200 }
      );
    }

    console.log("Evento recibido de WhatsApp", {
      messageId: message?.id ?? statuses[0]?.id,
      type: message?.type ?? "status",
    });

    const supabaseUrl =
      process.env.SUPABASE_URL;

    const supabaseSecretKey =
      process.env.SUPABASE_SECRET_KEY;

    const apiVersion =
      process.env.WHATSAPP_API_VERSION ??
      "v26.0";

    const openAiApiKey =
      process.env.OPENAI_API_KEY;

    const openAiModel =
      process.env.OPENAI_MODEL ??
      "gpt-5.6-luna";

    if (!supabaseUrl || !supabaseSecretKey) {
      console.error(
        "Faltan variables de Supabase"
      );

      return Response.json(
        {
          received: false,
          error: "Supabase config missing",
        },
        { status: 500 }
      );
    }

    const supabaseHeaders = {
      apikey: supabaseSecretKey,
      Authorization:
        `Bearer ${supabaseSecretKey}`,
      "Content-Type": "application/json",
    };

    const incomingPhoneNumberId =
      value?.metadata?.phone_number_id;

    if (!incomingPhoneNumberId) {
      console.warn("Webhook ignorado: phone_number_id ausente");

      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "phone_number_id missing",
        },
        { status: 200 }
      );
    }

    if (messageEcho) {
      return processWhatsAppMessageEcho({
        body,
        echo: messageEcho,
        incomingPhoneNumberId,
        supabaseHeaders,
        supabaseUrl,
      });
    }

    if (statuses.length > 0) {
      let recordedStatuses = 0;

      for (const status of statuses) {
        if (!status.id || !status.status || !status.timestamp) {
          continue;
        }

        const statusAt = new Date(Number(status.timestamp) * 1000);
        if (Number.isNaN(statusAt.getTime())) {
          continue;
        }

        const deliveryError = status.errors?.[0];
        const deliveryResponse = await fetch(
          `${supabaseUrl}/rest/v1/rpc/record_whatsapp_delivery_status`,
          {
            method: "POST",
            headers: supabaseHeaders,
            body: JSON.stringify({
              target_phone_number_id: incomingPhoneNumberId,
              target_message_id: status.id,
              target_status: status.status,
              target_status_at: statusAt.toISOString(),
              target_error_code: deliveryError?.code ?? null,
              target_error_message:
                deliveryError?.message ??
                deliveryError?.title ??
                deliveryError?.error_data?.details ??
                null,
            }),
          }
        );

        if (!deliveryResponse.ok) {
          console.error(
            "Error guardando estado de entrega:",
            await deliveryResponse.text()
          );

          return Response.json(
            { received: false, error: "Delivery status save failed" },
            { status: 500 }
          );
        }

        if ((await deliveryResponse.json()) === true) {
          recordedStatuses += 1;
        }
      }

      return Response.json(
        { received: true, delivery_statuses: recordedStatuses },
        { status: 200 }
      );
    }

    if (!message?.id || !message.from) {
      return Response.json(
        { received: true, ignored: true },
        { status: 200 }
      );
    }

    const duplicateResponse = await fetch(
      `${supabaseUrl}/rest/v1/messages` +
        `?whatsapp_message_id=eq.${encodeURIComponent(
          message.id
        )}` +
        `&select=id&limit=1`,
      {
        headers: supabaseHeaders,
      }
    );

    if (!duplicateResponse.ok) {
      console.error(
        "Error comprobando mensaje duplicado:",
        await duplicateResponse.text()
      );

      return Response.json(
        {
          received: false,
          error: "Duplicate lookup failed",
        },
        { status: 500 }
      );
    }

    const duplicateRows =
      await duplicateResponse.json();

    if (
      Array.isArray(duplicateRows) &&
      duplicateRows.length > 0 &&
      !context.isRetry
    ) {
      console.warn("Webhook ignorado: mensaje duplicado", {
        messageId: message.id,
      });

      return Response.json(
        {
          received: true,
          duplicate: true,
        },
        { status: 200 }
      );
    }

    // ==================================================
    // 1. IDENTIFICAR EMPRESA, NÚMERO Y ASISTENTE
    // ==================================================

    const whatsappNumberResponse =
      await fetch(
        `${supabaseUrl}/rest/v1/whatsapp_numbers` +
          `?phone_number_id=eq.${encodeURIComponent(
            incomingPhoneNumberId
          )}` +
          `&active=eq.true` +
          `&select=id,company_id,recruitment_company_id,assistant_id,mode,waba_id` +
          `&limit=1`,
        {
          headers: supabaseHeaders,
        }
      );

    if (!whatsappNumberResponse.ok) {
      console.error(
        "Error buscando número:",
        await whatsappNumberResponse.text()
      );

      return Response.json(
        {
          received: false,
          error:
            "WhatsApp number lookup failed",
        },
        { status: 500 }
      );
    }

    const whatsappNumbers =
      await whatsappNumberResponse.json();

    if (
      !Array.isArray(whatsappNumbers) ||
      whatsappNumbers.length === 0
    ) {
      console.warn("Webhook ignorado: número no registrado", {
        phoneNumberId: incomingPhoneNumberId,
      });

      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "company not found",
        },
        { status: 200 }
      );
    }

    const channelCompanyId =
      whatsappNumbers[0].company_id;

    const recruitmentCompanyId =
      whatsappNumbers[0].recruitment_company_id;

    const companyId =
      recruitmentCompanyId ?? channelCompanyId;

    const whatsappNumberDatabaseId =
      whatsappNumbers[0].id;

    const assistantId =
      whatsappNumbers[0].assistant_id;

    const wabaId =
      whatsappNumbers[0].waba_id;

    if (
      whatsappNumbers[0].mode === "notifications" &&
      !recruitmentCompanyId
    ) {
      console.warn("Webhook ignorado: canal de notificaciones", {
        phoneNumberId: incomingPhoneNumberId,
        companyId,
      });

      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "notification channel inbound message",
        },
        { status: 200 }
      );
    }

    const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
    const integrationToken = wabaId && encryptionKey
      ? await getMetaIntegrationAccessToken({
          companyId: channelCompanyId,
          encryptionKey,
          headers: supabaseHeaders,
          supabaseUrl,
          wabaId,
        })
      : null;
    const whatsappToken =
      integrationToken ??
      (recruitmentCompanyId
        ? process.env.WHATSAPP_ACCESS_TOKEN ?? null
        : null);

    // ==================================================
    // 2. CARGAR ASISTENTE
    // ==================================================

    let assistant: AssistantConfig | null =
      null;

    if (assistantId) {
      const assistantResponse =
        await fetch(
          `${supabaseUrl}/rest/v1/assistants` +
            `?id=eq.${encodeURIComponent(
              assistantId
            )}` +
            `&active=eq.true` +
            `&select=id,name,system_prompt,welcome_message,fallback_message` +
            `&limit=1`,
          {
            headers: supabaseHeaders,
          }
        );

      if (assistantResponse.ok) {
        const assistants =
          await assistantResponse.json();

        if (
          Array.isArray(assistants) &&
          assistants.length > 0
        ) {
          assistant = assistants[0];
        }
      }
    }

    const fallbackMessage =
      assistant?.fallback_message ??
      "Gracias por escribirnos. Tu consulta quedó registrada para seguimiento.";

    const systemPrompt =
      assistant?.system_prompt ??
      `Eres el asistente comercial de HO Data.
Responde de forma profesional, breve y clara.
No inventes información.`;

    // ==================================================
    // 3. CONTACTO
    // ==================================================

    const contactName =
      value?.contacts?.[0]?.profile?.name ??
      null;

    const contactResponse = await fetch(
      `${supabaseUrl}/rest/v1/contacts` +
        `?on_conflict=company_id,phone_number`,
      {
        method: "POST",
        headers: {
          ...supabaseHeaders,
          Prefer:
            "resolution=merge-duplicates,return=representation",
        },
        body: JSON.stringify({
          company_id: companyId,
          phone_number: message.from,
          name: contactName,
          archived_at: null,
          archived_by: null,
          updated_at:
            new Date().toISOString(),
        }),
      }
    );

    if (!contactResponse.ok) {
      console.error(
        "Error contacto:",
        await contactResponse.text()
      );

      return Response.json(
        {
          received: false,
          error: "Contact upsert failed",
        },
        { status: 500 }
      );
    }

    const contacts =
      await contactResponse.json();

    const contactId =
      contacts?.[0]?.id;

    if (!contactId) {
      return Response.json(
        {
          received: false,
          error: "Contact ID missing",
        },
        { status: 500 }
      );
    }

    // ==================================================
    // ==================================================
// 4. CONVERSACIÓN / DETECCIÓN DE NUEVO TEMA
// ==================================================

const now = new Date().toISOString();

const incomingText =
  extractMessageText(message);

// Buscar conversación activa actual
const activeConversationResponse =
  await fetch(
    `${supabaseUrl}/rest/v1/conversations` +
      `?company_id=eq.${encodeURIComponent(companyId)}` +
      `&contact_id=eq.${encodeURIComponent(contactId)}` +
      `&whatsapp_number_id=eq.${encodeURIComponent(
        whatsappNumberDatabaseId
      )}` +
      `&is_active=eq.true` +
      `&select=id,topic,status,automation_paused,created_at` +
      `&order=created_at.desc` +
      `&limit=1`,
    {
      headers: supabaseHeaders,
    }
  );

if (!activeConversationResponse.ok) {
  console.error(
    "Error buscando conversación activa:",
    await activeConversationResponse.text()
  );

  return Response.json(
    {
      received: false,
      error: "Active conversation lookup failed",
    },
    { status: 500 }
  );
}

const activeConversations =
  await activeConversationResponse.json();

let conversationId: string | null =
  activeConversations?.[0]?.id ?? null;

let automationPaused =
  activeConversations?.[0]?.automation_paused === true;

const currentTopic =
  activeConversations?.[0]?.topic ?? null;

let startNewConversation = false;
let detectedTopic: string | null = null;

// --------------------------------------------------
// Si ya existe conversación, evaluamos si el usuario
// cambió claramente de negocio/problema.
// --------------------------------------------------

if (
  conversationId &&
  incomingText &&
  openAiApiKey
) {
  let activeLeadSummary = null;

  const activeLeadResponse = await fetch(
    `${supabaseUrl}/rest/v1/leads` +
      `?conversation_id=eq.${encodeURIComponent(
        conversationId
      )}` +
      `&select=business_name,need_summary,current_system,company_size,interest,stage` +
      `&limit=1`,
    {
      headers: supabaseHeaders,
    }
  );

  if (activeLeadResponse.ok) {
    const activeLeads =
      await activeLeadResponse.json();

    activeLeadSummary =
      activeLeads?.[0] ?? null;
  }

  const recentMessagesResponse =
    await fetch(
      `${supabaseUrl}/rest/v1/messages` +
        `?conversation_id=eq.${encodeURIComponent(
          conversationId
        )}` +
        `&select=direction,message_text,created_at` +
        `&order=created_at.desc` +
        `&limit=6`,
      {
        headers: supabaseHeaders,
      }
    );

  let recentMessages = [];

  if (recentMessagesResponse.ok) {
    const rows =
      await recentMessagesResponse.json();

    if (Array.isArray(rows)) {
      recentMessages = rows.reverse();
    }
  }

  try {
    const topicResponse = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          Authorization:
            `Bearer ${openAiApiKey}`,
          "Content-Type":
            "application/json",
        },
        body: JSON.stringify({
          model: openAiModel,

          instructions: `
Decide si el nuevo mensaje continúa la oportunidad comercial actual
o si claramente inicia un negocio, empresa, problema o proyecto diferente.

Sé conservador, pero aplica obligatoriamente estas reglas:

1. Si el usuario identifica explícitamente un tipo de negocio diferente
al de la conversación actual, new_conversation debe ser true.

Esto aplica aunque ambos negocios tengan necesidades similares.

Ejemplos obligatorios:
- restaurante -> hotel = true
- hotel -> restaurante = true
- empresa de seguridad -> restaurante = true
- clínica -> gimnasio = true
- tienda -> hotel = true
- empresa A -> empresa B = true

2. Expresiones como:
- "tengo un hotel"
- "tengo un restaurante"
- "mi clínica"
- "mi empresa de seguridad"
- "tengo otra empresa"
- "otro negocio"
- "otro proyecto"

deben considerarse una nueva oportunidad si no corresponden
al negocio de la conversación actual.

3. No mezcles información de negocios diferentes aunque compartan
necesidades como:
- reservaciones
- atención por WhatsApp
- automatización
- ventas
- recursos humanos
- analítica de datos

Marca también new_conversation = true cuando:
- pasa de una empresa o negocio a otro;
- cambia a un problema empresarial claramente independiente;
- el usuario dice que quiere consultar otro caso, negocio o proyecto;
- los datos nuevos son incompatibles con la oportunidad anterior.

NO abras una conversación nueva solamente porque:
- haga otra pregunta sobre el mismo negocio;
- agregue un requisito;
- pregunte por otra función relacionada;
- pase de demo a cotización;
- solicite una propuesta;
- solicite una reunión;
- cambie detalles del mismo proyecto.

Cuando sea una nueva conversación:
- new_conversation debe ser true;
- topic debe describir brevemente el nuevo negocio o necesidad;
- no reutilices datos del lead anterior;
- no reutilices cantidad de empleados, sistemas, empresa,
  necesidades, interés ni notas del proyecto anterior.

Cuando sea el mismo proyecto:
- new_conversation debe ser false;
- topic puede ser null.

Prioriza la identidad del negocio sobre la similitud del problema.
`,

          input: JSON.stringify({
            current_topic: currentTopic,
            current_lead:
              activeLeadSummary,
            recent_messages:
              recentMessages,
            new_message:
              incomingText,
          }),

          reasoning: {
            effort: "none",
          },

          text: {
            format: {
              type: "json_schema",
              name:
                "conversation_topic_decision",
              strict: true,

              schema: {
                type: "object",
                additionalProperties: false,

                properties: {
                  new_conversation: {
                    type: "boolean",
                  },

                  topic: {
                    type: [
                      "string",
                      "null",
                    ],
                  },
                },

                required: [
                  "new_conversation",
                  "topic",
                ],
              },
            },
          },

          max_output_tokens: 150,
          store: false,
        }),
      }
    );

    const topicData: OpenAIResponse =
      await topicResponse.json();

    if (topicResponse.ok) {
      const topicText =
        extractOpenAIText(topicData);

      if (topicText) {
        const decision =
          JSON.parse(topicText);

        startNewConversation =
          decision.new_conversation === true;

        detectedTopic =
          decision.topic ?? null;
      }
    } else {
      console.error(
        "Error detectando cambio de tema:",
        JSON.stringify(
          topicData,
          null,
          2
        )
      );
    }
  } catch (error) {
    console.error(
      "Error evaluando conversación:",
      error
    );
  }
}

// --------------------------------------------------
// Si cambió de tema, cerramos la conversación anterior
// --------------------------------------------------

if (
  conversationId &&
  startNewConversation
) {
  const closeConversationResponse =
    await fetch(
      `${supabaseUrl}/rest/v1/conversations` +
        `?id=eq.${encodeURIComponent(
          conversationId
        )}`,
      {
        method: "PATCH",

        headers: {
          ...supabaseHeaders,
          Prefer: "return=minimal",
        },

        body: JSON.stringify({
          status: "closed",
          is_active: false,
          closed_at: now,
          updated_at: now,
        }),
      }
    );

  if (!closeConversationResponse.ok) {
    console.error(
      "Error cerrando conversación anterior:",
      await closeConversationResponse.text()
    );

    return Response.json(
      {
        received: false,
        error:
          "Previous conversation close failed",
      },
      { status: 500 }
    );
  }

  conversationId = null;
  automationPaused = false;

  console.log(
    "Nuevo tema detectado. Conversación anterior cerrada."
  );
}

// --------------------------------------------------
// Crear conversación nueva si no hay una activa
// --------------------------------------------------

if (!conversationId) {
  const createConversationResponse =
    await fetch(
      `${supabaseUrl}/rest/v1/conversations`,
      {
        method: "POST",

        headers: {
          ...supabaseHeaders,
          Prefer: "return=representation",
        },

        body: JSON.stringify({
          company_id: companyId,
          contact_id: contactId,

          whatsapp_number_id:
            whatsappNumberDatabaseId,

          status: "open",
          is_active: true,

          topic:
            detectedTopic ??
            null,

          last_message_at: now,
          updated_at: now,
        }),
      }
    );

  if (!createConversationResponse.ok) {
    console.error(
      "Error creando conversación:",
      await createConversationResponse.text()
    );

    return Response.json(
      {
        received: false,
        error:
          "Conversation create failed",
      },
      { status: 500 }
    );
  }

  const newConversations =
    await createConversationResponse.json();

  conversationId =
    newConversations?.[0]?.id ?? null;
}

// --------------------------------------------------
// Si continuamos la conversación actual,
// actualizamos la actividad.
// --------------------------------------------------

else {
  const updateConversationResponse =
    await fetch(
    `${supabaseUrl}/rest/v1/conversations` +
      `?id=eq.${encodeURIComponent(
        conversationId
      )}`,
    {
      method: "PATCH",

      headers: {
        ...supabaseHeaders,
        Prefer: "return=minimal",
      },

      body: JSON.stringify({
        last_message_at: now,
        updated_at: now,
      }),
    }
  );

  if (!updateConversationResponse.ok) {
    console.error(
      "Error actualizando conversación:",
      await updateConversationResponse.text()
    );

    return Response.json(
      {
        received: false,
        error: "Conversation update failed",
      },
      { status: 500 }
    );
  }
}

if (!conversationId) {
  return Response.json(
    {
      received: false,
      error: "Conversation ID missing",
    },
    { status: 500 }
  );
}

    // ==================================================
    // 5. GUARDAR MENSAJE ENTRANTE
    // ==================================================
    const incomingRecord = {
      company_id: companyId,
      contact_id: contactId,
      conversation_id: conversationId,
      whatsapp_message_id: message.id,
      phone_number: message.from,
      contact_name: contactName,
      message_type: message.type ?? null,
      message_text: incomingText,
      direction: "inbound",
      status: "received",
      ...extractMessageMedia(message),
      raw_payload: body,
    };

    const databaseResponse = await fetch(
      `${supabaseUrl}/rest/v1/messages` +
        `?on_conflict=whatsapp_message_id`,
      {
        method: "POST",
        headers: {
          ...supabaseHeaders,
          Prefer:
            "resolution=ignore-duplicates,return=representation",
        },
        body: JSON.stringify(
          incomingRecord
        ),
      }
    );

    if (!databaseResponse.ok) {
      console.error(
        "Error mensaje:",
        await databaseResponse.text()
      );

      return Response.json(
        {
          received: false,
          error: "Message insert failed",
        },
        { status: 500 }
      );
    }

    const insertedRows =
      await databaseResponse.json();

    if (
      Array.isArray(insertedRows) &&
      insertedRows.length === 0 &&
      !context.isRetry
    ) {
      console.warn("Mensaje entrante no insertado: duplicado", {
        messageId: message.id,
        companyId,
        conversationId,
      });

      return Response.json(
        {
          received: true,
          duplicate: true,
        },
        { status: 200 }
      );
    }

    if (message.type === "system") {
      console.log("Aviso interno de WhatsApp guardado sin respuesta automática", {
        companyId,
        conversationId,
        systemType: message.system?.type,
      });
      return Response.json(
        { received: true, saved: true, reply_sent: false, flow: "whatsapp_system" },
        { status: 200 }
      );
    }

    if (!assistant) {
      console.log("Respuesta automática omitida: asistente inactivo o no configurado", {
        companyId,
        whatsappNumberDatabaseId,
      });
      return Response.json(
        {
          received: true,
          saved: true,
          reply_sent: false,
          assistant_inactive: true,
        },
        { status: 200 }
      );
    }

    if (requestsHumanSupport(incomingText)) {
      const pausedAt = new Date().toISOString();
      const pauseResponse = await fetch(
        `${supabaseUrl}/rest/v1/conversations?id=eq.${encodeURIComponent(conversationId)}&company_id=eq.${encodeURIComponent(companyId)}`,
        {
          method: "PATCH",
          headers: { ...supabaseHeaders, Prefer: "return=minimal" },
          body: JSON.stringify({ automation_paused: true, automation_paused_at: pausedAt, automation_paused_by: null, updated_at: pausedAt }),
        }
      );
      if (!pauseResponse.ok) throw new Error("Conversation human handoff failed");
      const replySent = await sendWebhookTextReply({
        accessToken: whatsappToken, apiVersion, companyId, contactId, contactName, conversationId,
        eventKey: context.eventKey, existingMessageId: context.replyMessageId, headers: supabaseHeaders,
        incomingPhoneNumberId, rawPayload: body, recipientPhone: message.from,
        replyText: "Claro. Pausé las respuestas automáticas y una persona del equipo continuará la conversación por este medio.",
        supabaseUrl,
      });
      return Response.json(
        { received: true, saved: true, reply_sent: replySent, automation_paused: true, flow: "human_handoff" },
        { status: 200 }
      );
    }

    if (automationPaused) {
      console.log("Respuesta automática pausada por intervención humana", { companyId, conversationId });
      return Response.json(
        { received: true, saved: true, reply_sent: false, automation_paused: true },
        { status: 200 }
      );
    }

    const recruitmentIntake = await handleRecruitmentWhatsAppIntake({
      accessToken: whatsappToken,
      apiVersion,
      companyId,
      contactId,
      conversationId,
      incomingText: incomingText ?? "",
      media: message.image?.id
        ? { id: message.image.id }
        : message.document?.id
          ? { id: message.document.id, fileName: message.document.filename }
          : null,
      phone: message.from,
      headers: supabaseHeaders,
      supabaseUrl,
      whatsappMessageId: message.id,
      welcomeMessage: assistant?.welcome_message,
    });

    if (recruitmentIntake.handled) {
      const replySent = await sendWebhookTextReply({
        accessToken: whatsappToken,
        apiVersion,
        companyId,
        contactId,
        contactName,
        conversationId,
        eventKey: context.eventKey,
        existingMessageId: context.replyMessageId,
        headers: supabaseHeaders,
        incomingPhoneNumberId,
        rawPayload: body,
        recipientPhone: message.from,
        replyText: recruitmentIntake.replyText,
        supabaseUrl,
      });

      return Response.json(
        { received: true, saved: true, reply_sent: replySent, flow: "recruitment" },
        { status: 200 }
      );
    }

    const bookingIntake = await handleBookingWhatsAppIntake({
      companyId,
      contactId,
      contactName,
      conversationId,
      incomingText: incomingText ?? "",
      phone: message.from,
      headers: supabaseHeaders,
      supabaseUrl,
    });

    if (bookingIntake.handled) {
      const replySent = await sendWebhookTextReply({
        accessToken: whatsappToken,
        apiVersion,
        companyId,
        contactId,
        contactName,
        conversationId,
        eventKey: context.eventKey,
        existingMessageId: context.replyMessageId,
        headers: supabaseHeaders,
        incomingPhoneNumberId,
        rawPayload: body,
        recipientPhone: message.from,
        replyText: bookingIntake.replyText,
        supabaseUrl,
      });
      return Response.json(
        { received: true, saved: true, reply_sent: replySent, flow: "booking" },
        { status: 200 }
      );
    }

    if (!incomingText && ["audio", "video", "sticker"].includes(message.type ?? "")) {
      const mediaLabel = message.type === "audio"
        ? "audio"
        : message.type === "video"
          ? "video"
          : "sticker";
      const replySent = await sendWebhookTextReply({
        accessToken: whatsappToken,
        apiVersion,
        companyId,
        contactId,
        contactName,
        conversationId,
        eventKey: context.eventKey,
        existingMessageId: context.replyMessageId,
        headers: supabaseHeaders,
        incomingPhoneNumberId,
        rawPayload: body,
        recipientPhone: message.from,
        replyText: `Recibimos tu ${mediaLabel}. Para que el asistente pueda ayudarte correctamente, escribí tu consulta en un mensaje de texto.`,
        supabaseUrl,
      });
      return Response.json(
        { received: true, saved: true, reply_sent: replySent, flow: "unsupported_media_guidance" },
        { status: 200 }
      );
    }

    if (!incomingText) {
      console.log("Respuesta automática omitida para interacción sin texto", {
        companyId,
        conversationId,
        messageType: message.type,
      });
      return Response.json(
        { received: true, saved: true, reply_sent: false, flow: "non_text_interaction" },
        { status: 200 }
      );
    }

    const caseFile = await ensureWhatsAppCase({
      applicantName: contactName,
      applicantPhone: message.from,
      companyId,
      contactId,
      conversationId,
      hasMedia: message.type === "document" || message.type === "image",
      headers: supabaseHeaders,
      incomingText,
      supabaseUrl,
    });

    let mediaProgressReply: string | null = null;
    const incomingMedia = message.document ?? message.image;
    if (caseFile && incomingMedia?.id) {
      const expectedRequirement = getNextWhatsAppCaseRequirement(caseFile.requirements);
      const requiresSinpeReceipt =
        expectedRequirement?.requirement_key === "comprobante_pago_sinpe";
      if (requiresSinpeReceipt && !isValidSinpeReceiptMessage(message.type)) {
        mediaProgressReply =
          "Para continuar con el trámite, primero envíe como imagen la captura del depósito SINPE por ₡35.000.";
      } else if (!whatsappToken) {
        console.error("Documento de WhatsApp no almacenado: credencial tenant ausente", {
          companyId,
          conversationId,
        });
      } else {
        try {
          await storeWhatsAppCaseMedia({
            accessToken: whatsappToken,
            apiVersion,
            caseFileId: caseFile.id,
            companyId,
            fileName: message.document?.filename,
            headers: supabaseHeaders,
            mediaId: incomingMedia.id,
            requirementId: expectedRequirement?.id,
            supabaseUrl,
            whatsappMessageId: message.id,
          });
          if (expectedRequirement) expectedRequirement.status = "received";

          if (
            expectedRequirement?.requirement_key === "cedula_frente" &&
            message.document?.mime_type === "application/pdf"
          ) {
            const reverseRequirement = caseFile.requirements.find(
              (requirement) => requirement.requirement_key === "cedula_reverso"
            );
            if (reverseRequirement) {
              const reverseResponse = await fetch(
                `${supabaseUrl}/rest/v1/case_requirements` +
                  `?id=eq.${encodeURIComponent(reverseRequirement.id)}` +
                  `&company_id=eq.${encodeURIComponent(companyId)}` +
                  `&case_file_id=eq.${encodeURIComponent(caseFile.id)}`,
                {
                  method: "PATCH",
                  headers: { ...supabaseHeaders, Prefer: "return=minimal" },
                  body: JSON.stringify({
                    status: "received",
                    review_note: "Cédula recibida en un solo PDF para validar ambas caras.",
                    received_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  }),
                }
              );
              if (reverseResponse.ok) reverseRequirement.status = "received";
            }
          }

          const nextRequirement = getNextWhatsAppCaseRequirement(caseFile.requirements);
          if (caseFile.requirements.every(
            (requirement) => !requirement.required || requirement.status !== "missing"
          )) {
            if (caseFile.status === "ready_to_submit") {
              mediaProgressReply = `Recibimos ${expectedRequirement?.label ?? "el comprobante"}. El depósito queda pendiente de validación humana y el expediente se mantiene para tramitar.`;
            } else {
              const readyResponse = await fetch(
                `${supabaseUrl}/rest/v1/case_files` +
                  `?id=eq.${encodeURIComponent(caseFile.id)}` +
                  `&company_id=eq.${encodeURIComponent(companyId)}`,
                {
                  method: "PATCH",
                  headers: { ...supabaseHeaders, Prefer: "return=minimal" },
                  body: JSON.stringify({
                    status: "ready_for_review",
                    updated_at: new Date().toISOString(),
                  }),
                }
              );
              if (readyResponse.ok) {
                caseFile.status = "ready_for_review";
                mediaProgressReply = `Recibimos ${expectedRequirement?.label ?? "el documento"}. El expediente está completo y pendiente de revisión.`;
              }
            }
          } else if (expectedRequirement && nextRequirement) {
            mediaProgressReply = `Recibimos ${expectedRequirement.label}. Ahora envíe ${nextRequirement.label}.`;
          } else {
            mediaProgressReply = "Recibimos el documento para revisión.";
          }
        } catch (error) {
          console.error("Documento de WhatsApp no almacenado", {
            companyId,
            conversationId,
            error: error instanceof Error ? error.message : "unknown",
          });
        }
      }
    }

    // ==================================================
    // 6. HISTORIAL
    // ==================================================

    const historyResponse = await fetch(
      `${supabaseUrl}/rest/v1/messages` +
        `?conversation_id=eq.${encodeURIComponent(
          conversationId
        )}` +
        `&select=direction,message_text,created_at` +
        `&order=created_at.desc` +
        `&limit=16`,
      {
        headers: supabaseHeaders,
      }
    );

    let history: HistoryMessage[] = [];

    if (historyResponse.ok) {
      const historyData =
        await historyResponse.json();

      if (Array.isArray(historyData)) {
        history = historyData.reverse();
      }
    }

    // ==================================================
    // 7. LEAD EXISTENTE
    // ==================================================

    const currentLeadResponse =
      await fetch(
        `${supabaseUrl}/rest/v1/leads` +
          `?company_id=eq.${encodeURIComponent(
            companyId
          )}` +
          `&conversation_id=eq.${encodeURIComponent(
            conversationId
          )}` +
          `&select=id,business_name,contact_person,need_summary,current_system,company_size,interest,stage,qualified,human_followup,notes` +
          `&limit=1`,
        {
          headers: supabaseHeaders,
        }
      );

    let currentLead: LeadRecord | null =
      null;

    if (currentLeadResponse.ok) {
      const leadRows =
        await currentLeadResponse.json();

      if (
        Array.isArray(leadRows) &&
        leadRows.length > 0
      ) {
        currentLead = leadRows[0];
      }
    }

    // ==================================================
    // 8. IA + CALIFICACIÓN DEL LEAD
    // ==================================================

    const isFirstAssistantReply = !history.some(
      (item) => item.direction === "outbound"
    );

    const isSiempreAlDiaPricingQuestion =
      assistant?.id === "ad000000-0000-4000-8000-000000000001" &&
      detectPricingQuestion(incomingText);

    let replyText = mediaProgressReply ?? (
      isFirstAssistantReply && isSiempreAlDiaPricingQuestion
        ? "El servicio cuesta ₡35.000. El pago se realiza por SINPE Móvil y el número para realizarlo se le indicará al final del proceso."
        : isFirstAssistantReply && assistant?.welcome_message
        ? assistant.welcome_message
        : fallbackMessage
    );

    let salesResult:
      | SalesAIResult
      | null = null;

    if (
      openAiApiKey &&
      incomingText &&
      assistant &&
      !mediaProgressReply &&
      !(isFirstAssistantReply && isSiempreAlDiaPricingQuestion)
    ) {
      const aiInput = history
        .filter(
          (item) =>
            typeof item.message_text ===
              "string" &&
            item.message_text.trim().length >
              0
        )
        .map((item) => ({
          role:
            item.direction === "outbound"
              ? "assistant"
              : "user",
          content:
            item.message_text as string,
        }));

      const crmInstructions = `
${systemPrompt}

Contexto del expediente activo:
${JSON.stringify(caseFile ?? {})}

Además de responder, registra el contexto de la conversación. El prompt del asistente es la fuente principal y autoritativa sobre el negocio, sus servicios y sus capacidades. Si el asistente gestiona trámites de ControlPAS, trata los campos de análisis como metadatos operativos y obedece primero las reglas del asistente.

Información existente del lead:
${JSON.stringify(currentLead ?? {})}

Reglas comerciales:

- reply_text es únicamente el mensaje que verá el cliente.
- Mantén reply_text natural, profesional y relativamente breve.
- Haz una sola pregunta a la vez cuando necesites más información.
- No inventes datos que el prospecto no haya dado.
- Si la solicitud está claramente fuera del alcance del negocio descrito en el prompt del asistente, indícalo de forma breve y amable. No prometas orientación, gestión ni seguimiento humano y no hagas preguntas para calificar esa solicitud.
- No uses promesas hechas por respuestas anteriores como evidencia de que el negocio ofrece un servicio.
- Si desconoces un dato comercial, devuelve null.
- need_summary resume el problema o necesidad principal.
- current_system indica qué sistema usa actualmente: Excel, ERP, software de RRHH, procesos manuales, etc.
- company_size conserva información como "80 empleados" cuando el prospecto la indique.
- business_name es el nombre de la empresa si fue indicado.
- contact_person es el nombre de la persona si se conoce.
- interest resume qué servicio o solución le interesa.

Pipeline:
- new: todavía hay poca información.
- qualified: existe una necesidad clara compatible con el negocio descrito en el prompt del asistente.
- follow_up: el prospecto requiere seguimiento comercial.
- demo: solicitó una demostración o aceptó coordinar una.
- proposal: solicitó o está esperando una propuesta/cotización concreta.
- won: confirmó contratación.
- lost: indicó claramente que no continuará.

qualified debe ser true cuando exista una necesidad clara que el negocio descrito en el prompt del asistente pueda atender.

human_followup debe ser true si el prospecto:
- pide hablar con una persona,
- solicita una demo,
- solicita una cotización o propuesta,
- quiere contratar,
- pide coordinar una reunión,
- o requiere una acción humana concreta.

notes contiene únicamente información comercial útil que no encaje claramente en los otros campos.
`;

      try {
        const openAiResponse =
          await fetch(
            "https://api.openai.com/v1/responses",
            {
              method: "POST",
              headers: {
                Authorization:
                  `Bearer ${openAiApiKey}`,
                "Content-Type":
                  "application/json",
              },
              body: JSON.stringify({
                model: openAiModel,
                instructions:
                  crmInstructions,
                input: aiInput,

                reasoning: {
                  effort: "none",
                },

                text: {
                  format: {
                    type: "json_schema",
                    name:
                      "ho_data_sales_analysis",
                    strict: true,
                    schema: {
                      type: "object",
                      additionalProperties:
                        false,
                      properties: {
                        reply_text: {
                          type: "string",
                        },

                        business_name: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        contact_person: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        need_summary: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        current_system: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        company_size: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        interest: {
                          type: [
                            "string",
                            "null",
                          ],
                        },

                        stage: {
                          type: "string",
                          enum: [
                            "new",
                            "qualified",
                            "follow_up",
                            "demo",
                            "proposal",
                            "won",
                            "lost",
                          ],
                        },

                        qualified: {
                          type: "boolean",
                        },

                        human_followup: {
                          type: "boolean",
                        },

                        notes: {
                          type: [
                            "string",
                            "null",
                          ],
                        },
                      },

                      required: [
                        "reply_text",
                        "business_name",
                        "contact_person",
                        "need_summary",
                        "current_system",
                        "company_size",
                        "interest",
                        "stage",
                        "qualified",
                        "human_followup",
                        "notes",
                      ],
                    },
                  },
                },

                max_output_tokens: 600,
                store: false,
              }),
            }
          );

        const aiData: OpenAIResponse =
          await openAiResponse.json();

        if (!openAiResponse.ok) {
          console.error(
            "Error OpenAI:",
            JSON.stringify(
              aiData,
              null,
              2
            )
          );
        } else {
          const structuredText =
            extractOpenAIText(aiData);

          if (structuredText) {
            try {
              salesResult =
                JSON.parse(
                  structuredText
                ) as SalesAIResult;

              if (
                salesResult.reply_text
              ) {
                replyText = isFirstAssistantReply && assistant.welcome_message
                  ? `${assistant.welcome_message.trim()}\n\n${salesResult.reply_text}`
                  : salesResult.reply_text;
              }
            } catch (error) {
              console.error(
                "No se pudo leer JSON de IA:",
                error
              );
            }
          }
        }
      } catch (error) {
        console.error(
          "Error conectando OpenAI:",
          error
        );
      }
    }

    // ==================================================
    // 9. REGLAS EXPLÍCITAS + CREAR / ACTUALIZAR LEAD
    // ==================================================

    const explicitIntent =
      detectExplicitSalesIntent(incomingText);

    const finalStage = chooseStage(
      currentLead?.stage,
      explicitIntent?.stage ??
        salesResult?.stage
    );

    const leadRecord = {
      company_id: companyId,
      contact_id: contactId,
      conversation_id: conversationId,

      business_name:
        salesResult?.business_name ??
        currentLead?.business_name ??
        null,

      contact_person:
        salesResult?.contact_person ??
        currentLead?.contact_person ??
        contactName ??
        null,

      need_summary:
        salesResult?.need_summary ??
        currentLead?.need_summary ??
        null,

      current_system:
        salesResult?.current_system ??
        currentLead?.current_system ??
        null,

      company_size:
        salesResult?.company_size ??
        currentLead?.company_size ??
        null,

      interest:
        salesResult?.interest ??
        currentLead?.interest ??
        null,

      stage: finalStage,

      qualified:
        currentLead?.qualified === true ||
        salesResult?.qualified === true ||
        explicitIntent?.qualified === true,

      human_followup:
        currentLead?.human_followup === true ||
        salesResult?.human_followup === true ||
        explicitIntent?.humanFollowup === true,

      source: "whatsapp",

      notes:
        salesResult?.notes ??
        currentLead?.notes ??
        null,

      updated_at:
        new Date().toISOString(),
    };

   const leadResponse = await fetch(
  `${supabaseUrl}/rest/v1/leads` +
    `?on_conflict=company_id,conversation_id`,
  {
    method: "POST",
    headers: {
      ...supabaseHeaders,
      Prefer:
        "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify(leadRecord),
  }
);

let savedLeadId =
  currentLead?.id ?? null;

if (!leadResponse.ok) {
  console.error(
    "Error guardando lead:",
    await leadResponse.text()
  );

  return Response.json(
    {
      received: false,
      error: "Lead save failed",
    },
    { status: 500 }
  );
} else {
  const savedLeads =
    await leadResponse.json();

  savedLeadId =
    savedLeads?.[0]?.id ??
    savedLeadId;
}

if (leadRecord.qualified === true) {
  const recruitmentContext = [
    incomingText,
    leadRecord.need_summary,
    leadRecord.interest,
    leadRecord.notes,
    ...history.map((item) => item.message_text),
  ].filter((value): value is string => typeof value === "string" && value.trim().length > 0).join(" ");
  const normalizedRecruitmentContext = recruitmentContext
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (/\b(postul|vacante|empleo|puesto|curricul|\bcv\b|oficial de seguridad)\w*/.test(normalizedRecruitmentContext)) {
    const [sessionLookup, jobsLookup] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/recruitment_whatsapp_sessions?company_id=eq.${encodeURIComponent(companyId)}&conversation_id=eq.${encodeURIComponent(conversationId)}&select=application_id&limit=1`,
        { headers: supabaseHeaders }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/recruitment_job_openings?company_id=eq.${encodeURIComponent(companyId)}&status=eq.published&select=id,title,location&order=created_at.asc`,
        { headers: supabaseHeaders }
      ),
    ]);
    const existingSessions = sessionLookup.ok
      ? await sessionLookup.json() as Array<{ application_id: string | null }>
      : [];
    const availableJobs = jobsLookup.ok
      ? await jobsLookup.json() as Array<{ id: string; title: string; location: string | null }>
      : [];

    if (!existingSessions[0]?.application_id && availableJobs.length) {
      const scoredJobs = availableJobs.map((job) => {
        const title = job.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const location = (job.location ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const titleWords = title.split(/\s+/).filter((word) => word.length >= 4 && !["para", "como"].includes(word));
        const score = titleWords.filter((word) => normalizedRecruitmentContext.includes(word)).length +
          (location && normalizedRecruitmentContext.includes(location) ? 3 : 0) +
          (normalizedRecruitmentContext.includes(title) ? 5 : 0);
        return { job, score };
      }).sort((left, right) => right.score - left.score);
      const bestMatch = scoredJobs[0];
      const tied = scoredJobs[1] && scoredJobs[1].score === bestMatch?.score;

      if (bestMatch && bestMatch.score >= 2 && !tied) {
        const statedName = extractCandidateNameFromMessages([
          ...history
            .filter((item) => item.direction === "inbound")
            .map((item) => item.message_text),
          incomingText,
        ]);
        const analyzedName = splitCandidateName(leadRecord.contact_person);
        const whatsappName = splitCandidateName(contactName);
        const candidateName = statedName ?? analyzedName ?? whatsappName ?? {
          firstName: "Candidato",
          lastName: null,
        };
        const firstName = candidateName.firstName;
        const lastName = candidateName.lastName;
        const applicationResponse = await fetch(
          `${supabaseUrl}/rest/v1/rpc/create_recruitment_whatsapp_application`,
          {
            method: "POST",
            headers: supabaseHeaders,
            body: JSON.stringify({
              target_company_id: companyId,
              target_contact_id: contactId,
              target_conversation_id: conversationId,
              target_job_id: bestMatch.job.id,
              target_first_name: firstName,
              target_last_name: lastName,
              target_identification: null,
              target_phone: message.from,
              target_email: null,
              target_province: null,
              target_experience_summary: leadRecord.need_summary,
              target_availability: null,
            }),
          }
        );

        if (applicationResponse.ok) {
          const applicationId = await applicationResponse.json() as string;
          await fetch(
            `${supabaseUrl}/rest/v1/recruitment_whatsapp_sessions?on_conflict=company_id,conversation_id`,
            {
              method: "POST",
              headers: { ...supabaseHeaders, Prefer: "resolution=merge-duplicates,return=minimal" },
              body: JSON.stringify({
                company_id: companyId,
                conversation_id: conversationId,
                contact_id: contactId,
                selected_job_id: bestMatch.job.id,
                application_id: applicationId,
                step: lastName ? "identification" : "last_name",
                data: {
                  first_name: firstName,
                  last_name: lastName,
                  experience_summary: leadRecord.need_summary,
                  source: "qualified_conversation",
                },
                updated_at: new Date().toISOString(),
              }),
            }
          );
          console.log("Qualified recruitment conversation converted automatically", {
            companyId,
            conversationId,
            applicationId,
            jobId: bestMatch.job.id,
          });
        } else {
          console.error("Automatic recruitment conversion failed", {
            companyId,
            conversationId,
            response: await applicationResponse.text(),
          });
        }
      }
    }
  }
}

/*
 * Enviamos alerta cuando:
 * - el lead pide seguimiento humano por primera vez, o
 * - cambia de etapa comercial, por ejemplo follow_up -> demo.
 */
const shouldNotify =
  leadRecord.human_followup === true &&
  (
    currentLead?.human_followup !== true ||
    currentLead?.stage !== finalStage
  );

if (shouldNotify && savedLeadId) {
  const brevoApiKey =
    process.env.BREVO_API_KEY;

  const brevoFromEmail =
    process.env.BREVO_FROM_EMAIL;

  const brevoFromName =
    process.env.BREVO_FROM_NAME ?? "HO Data";

  if (
    brevoApiKey &&
    brevoFromEmail
  ) {
    const recipientsResponse =
      await fetch(
        `${supabaseUrl}/rest/v1/notification_recipients` +
          `?company_id=eq.${encodeURIComponent(
            companyId
          )}` +
          `&channel=eq.email` +
          `&active=eq.true` +
          `&select=name,destination`,
        {
          headers: supabaseHeaders,
        }
      );

    if (recipientsResponse.ok) {
      const recipients =
        await recipientsResponse.json();

      const alertText =
`Nuevo lead requiere seguimiento comercial.

Etapa: ${finalStage}
Contacto: ${leadRecord.contact_person ?? contactName ?? "No indicado"}
Empresa: ${leadRecord.business_name ?? "No indicada"}
WhatsApp: ${message.from}
Tamaño: ${leadRecord.company_size ?? "No indicado"}
Sistema actual: ${leadRecord.current_system ?? "No indicado"}
Interés: ${leadRecord.interest ?? "No indicado"}

Necesidad:
${leadRecord.need_summary ?? "No indicada"}

Notas:
${leadRecord.notes ?? "Sin notas"}

Revisar este lead en HO Data.`;

      for (const recipient of recipients) {
        const destination =
          recipient?.destination;

        if (!destination) {
          continue;
        }

        const emailResponse =
          await fetch(
            "https://api.brevo.com/v3/smtp/email",
            {
              method: "POST",
              headers: {
                "api-key":
                  brevoApiKey,
                "Content-Type":
                  "application/json",
                Accept:
                  "application/json",
              },
              body: JSON.stringify({
                sender: {
                  name:
                    brevoFromName,
                  email:
                    brevoFromEmail,
                },
                to: [
                  {
                    email:
                      destination,
                    name:
                      recipient?.name ??
                      "HO Data Comercial",
                  },
                ],
                subject:
                  `Nuevo lead ${finalStage} - HO Data`,
                textContent:
                  alertText,
              }),
            }
          );

        const emailResult =
          await emailResponse.json();

        const notificationStatus =
          emailResponse.ok
            ? "sent"
            : "failed";

        if (!emailResponse.ok) {
          console.error(
            "Error enviando correo Brevo:",
            JSON.stringify(
              emailResult,
              null,
              2
            )
          );
        } else {
          console.log(
            "Alerta enviada por correo"
          );
        }

        const notificationResponse =
          await fetch(
          `${supabaseUrl}/rest/v1/notifications`,
          {
            method: "POST",
            headers:
              supabaseHeaders,
            body: JSON.stringify({
              company_id:
                companyId,
              lead_id:
                savedLeadId,
              channel:
                "email",
              destination,
              status:
                notificationStatus,
              message:
                alertText,
              sent_at:
                emailResponse.ok
                  ? new Date().toISOString()
                  : null,
            }),
          }
        );

        if (!notificationResponse.ok) {
          console.error(
            "Error guardando notificación:",
            await notificationResponse.text()
          );
        }
      }
    } else {
      console.error(
        "Error buscando destinatarios de correo:",
        await recipientsResponse.text()
      );
    }
  } else {
    console.error(
      "Falta configuración de Brevo"
    );
  }
}

    // ==================================================
    // 10. ENVIAR RESPUESTA POR WHATSAPP
    // ==================================================

    if (!whatsappToken && !context.replyMessageId) {
      console.warn("Respuesta de WhatsApp omitida: token ausente", {
        phoneNumberId: incomingPhoneNumberId,
        companyId,
      });

      return Response.json(
        {
          received: true,
          saved: true,
          reply_sent: false,
        },
        { status: 200 }
      );
    }

    let outboundMessageId = context.replyMessageId;
    let sendResult: unknown = null;

    if (!outboundMessageId) {
      const sendResponse = await fetch(
        `https://graph.facebook.com/${apiVersion}/${incomingPhoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization:
              `Bearer ${whatsappToken}`,
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: message.from,
            type: "text",
            text: {
              preview_url: false,
              body: replyText,
            },
          }),
        }
      );

      sendResult = await sendResponse.json();

      if (!sendResponse.ok) {
        console.error(
          "Error WhatsApp:",
          JSON.stringify(
            sendResult,
            null,
            2
          )
        );

        return Response.json(
          {
            received: true,
            saved: true,
            reply_sent: false,
          },
          { status: 200 }
        );
      }

      if (
        typeof sendResult === "object" &&
        sendResult !== null &&
        "messages" in sendResult &&
        Array.isArray(sendResult.messages)
      ) {
        outboundMessageId = sendResult.messages[0]?.id;
      }

      if (!outboundMessageId) {
        console.warn("Meta aceptó la respuesta sin devolver message ID", {
          phoneNumberId: incomingPhoneNumberId,
          companyId,
        });
      }

      if (outboundMessageId) {
        console.log("Respuesta enviada por WhatsApp", {
          phoneNumberId: incomingPhoneNumberId,
          companyId,
          messageId: outboundMessageId,
        });

        await markWebhookReplySent(
          context.eventKey,
          outboundMessageId
        );
      }
    }

    // ==================================================
    // 11. GUARDAR RESPUESTA SALIENTE
    // ==================================================

    if (outboundMessageId) {
      const outboundDatabaseResponse =
        await fetch(
        `${supabaseUrl}/rest/v1/messages` +
          `?on_conflict=whatsapp_message_id`,
        {
          method: "POST",
          headers: {
            ...supabaseHeaders,
            Prefer:
              "resolution=ignore-duplicates,return=minimal",
          },
          body: JSON.stringify({
            company_id: companyId,
            contact_id: contactId,
            conversation_id:
              conversationId,

            whatsapp_message_id:
              outboundMessageId,

            phone_number:
              message.from,

            contact_name:
              contactName,

            message_type: "text",

            message_text:
              replyText,

            direction:
              "outbound",

            status: "sent",

            raw_payload:
              sendResult,
          }),
        }
      );

      if (!outboundDatabaseResponse.ok) {
        console.error(
          "Error guardando mensaje saliente:",
          await outboundDatabaseResponse.text()
        );
      }
    }

    console.log(
      "Proceso comercial completado:",
      {
        companyId,
        contactId,
        conversationId,
        stage: finalStage,
        qualified:
          leadRecord.qualified,
        human_followup:
          leadRecord.human_followup,
      }
    );

    return Response.json(
      {
        received: true,
        saved: true,
        reply_sent: true,
        stage: finalStage,
        qualified:
          leadRecord.qualified,
        human_followup:
          leadRecord.human_followup,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "Error procesando webhook:",
      error
    );

    return Response.json(
      {
        received: false,
      },
      { status: 400 }
    );
  }
}
