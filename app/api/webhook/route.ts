type WhatsAppMessage = {
  id?: string;
  from?: string;
  type?: string;
  text?: {
    body?: string;
  };
  button?: {
    text?: string;
  };
  interactive?: {
    button_reply?: {
      title?: string;
    };
    list_reply?: {
      title?: string;
    };
  };
  image?: {
    caption?: string;
  };
  document?: {
    caption?: string;
  };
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

    default:
      return null;
  }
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
    const body = await request.json();

    console.log(
      "Evento recibido de WhatsApp:",
      JSON.stringify(body, null, 2)
    );

    const change = body?.entry?.[0]?.changes?.[0];
    const value = change?.value;

    const message: WhatsAppMessage | undefined =
      value?.messages?.[0];

    // Meta también manda estados de entrega,
    // lectura y otros eventos.
    if (!message?.id || !message.from) {
      return Response.json(
        {
          received: true,
          ignored: true,
        },
        { status: 200 }
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey =
      process.env.SUPABASE_SECRET_KEY;

    const whatsappToken =
      process.env.WHATSAPP_ACCESS_TOKEN;

    const apiVersion =
      process.env.WHATSAPP_API_VERSION ?? "v26.0";

    const openAiApiKey =
      process.env.OPENAI_API_KEY;

    const openAiModel =
      process.env.OPENAI_MODEL ?? "gpt-5.6-luna";

    if (!supabaseUrl || !supabaseSecretKey) {
      console.error("Faltan variables de Supabase");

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
      Authorization: `Bearer ${supabaseSecretKey}`,
      "Content-Type": "application/json",
    };

    const incomingPhoneNumberId =
      value?.metadata?.phone_number_id;

    if (!incomingPhoneNumberId) {
      console.error(
        "No llegó metadata.phone_number_id"
      );

      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "phone_number_id missing",
        },
        { status: 200 }
      );
    }

    // ===================================================
    // 1. IDENTIFICAR EMPRESA, NÚMERO Y ASISTENTE
    // ===================================================

    const whatsappNumberResponse = await fetch(
      `${supabaseUrl}/rest/v1/whatsapp_numbers` +
        `?phone_number_id=eq.${encodeURIComponent(
          incomingPhoneNumberId
        )}` +
        `&active=eq.true` +
        `&select=id,company_id,assistant_id` +
        `&limit=1`,
      {
        method: "GET",
        headers: supabaseHeaders,
      }
    );

    if (!whatsappNumberResponse.ok) {
      const errorText =
        await whatsappNumberResponse.text();

      console.error(
        "Error buscando número empresarial:",
        errorText
      );

      return Response.json(
        {
          received: false,
          error: "WhatsApp number lookup failed",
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
      console.error(
        "Número sin empresa asignada:",
        incomingPhoneNumberId
      );

      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "company not found",
        },
        { status: 200 }
      );
    }

    const companyId =
      whatsappNumbers[0].company_id;

    const whatsappNumberDatabaseId =
      whatsappNumbers[0].id;

    const assistantId =
      whatsappNumbers[0].assistant_id;

    // ===================================================
    // 2. CARGAR CONFIGURACIÓN DEL ASISTENTE
    // ===================================================

    let assistant: AssistantConfig | null = null;

    if (assistantId) {
      const assistantResponse = await fetch(
        `${supabaseUrl}/rest/v1/assistants` +
          `?id=eq.${encodeURIComponent(assistantId)}` +
          `&active=eq.true` +
          `&select=id,name,system_prompt,welcome_message,fallback_message` +
          `&limit=1`,
        {
          method: "GET",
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
      } else {
        console.error(
          "No se pudo cargar el asistente:",
          await assistantResponse.text()
        );
      }
    }

    const fallbackMessage =
      assistant?.fallback_message ??
      "Gracias por escribirnos. Tu consulta quedó registrada y el equipo de HO Data podrá darle seguimiento.";

    const systemPrompt =
      assistant?.system_prompt ??
      `Eres el asistente virtual de HO Data.
Responde de forma profesional, breve y clara.
No inventes información.
Si no tienes suficiente información, indica que un miembro del equipo dará seguimiento.`;

    // ===================================================
    // 3. CREAR / ACTUALIZAR CONTACTO
    // ===================================================

    const contactName =
      value?.contacts?.[0]?.profile?.name ?? null;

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
          updated_at: new Date().toISOString(),
        }),
      }
    );

    if (!contactResponse.ok) {
      console.error(
        "Error creando contacto:",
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

    // ===================================================
    // 4. CREAR / ACTUALIZAR CONVERSACIÓN
    // ===================================================

    const now =
      new Date().toISOString();

    const conversationResponse = await fetch(
      `${supabaseUrl}/rest/v1/conversations` +
        `?on_conflict=company_id,contact_id,whatsapp_number_id`,
      {
        method: "POST",
        headers: {
          ...supabaseHeaders,
          Prefer:
            "resolution=merge-duplicates,return=representation",
        },
        body: JSON.stringify({
          company_id: companyId,
          contact_id: contactId,
          whatsapp_number_id:
            whatsappNumberDatabaseId,
          status: "open",
          last_message_at: now,
          updated_at: now,
        }),
      }
    );

    if (!conversationResponse.ok) {
      console.error(
        "Error creando conversación:",
        await conversationResponse.text()
      );

      return Response.json(
        {
          received: false,
          error: "Conversation upsert failed",
        },
        { status: 500 }
      );
    }

    const conversations =
      await conversationResponse.json();

    const conversationId =
      conversations?.[0]?.id;

    if (!conversationId) {
      return Response.json(
        {
          received: false,
          error: "Conversation ID missing",
        },
        { status: 500 }
      );
    }

    // ===================================================
    // 5. GUARDAR MENSAJE ENTRANTE
    // ===================================================

    const incomingText =
      extractMessageText(message);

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
        body: JSON.stringify(incomingRecord),
      }
    );

    if (!databaseResponse.ok) {
      console.error(
        "Error guardando mensaje:",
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

    // Evita responder dos veces si Meta reenvía
    // exactamente el mismo webhook.
    if (
      Array.isArray(insertedRows) &&
      insertedRows.length === 0
    ) {
      console.log(
        "Mensaje duplicado ignorado:",
        message.id
      );

      return Response.json(
        {
          received: true,
          duplicate: true,
        },
        { status: 200 }
      );
    }

    // ===================================================
    // 6. RECUPERAR HISTORIAL DE LA CONVERSACIÓN
    // ===================================================

    const historyResponse = await fetch(
      `${supabaseUrl}/rest/v1/messages` +
        `?conversation_id=eq.${encodeURIComponent(
          conversationId
        )}` +
        `&select=direction,message_text,created_at` +
        `&order=created_at.desc` +
        `&limit=12`,
      {
        method: "GET",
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
    } else {
      console.error(
        "Error cargando historial:",
        await historyResponse.text()
      );
    }

    // ===================================================
    // 7. GENERAR RESPUESTA CON OPENAI
    // ===================================================

    let replyText = fallbackMessage;

    if (
      openAiApiKey &&
      incomingText &&
      assistant
    ) {
      const aiInput = history
        .filter(
          (item) =>
            typeof item.message_text === "string" &&
            item.message_text.trim().length > 0
        )
        .map((item) => ({
          role:
            item.direction === "outbound"
              ? "assistant"
              : "user",
          content: item.message_text as string,
        }));

      try {
        const openAiResponse = await fetch(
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
              instructions: systemPrompt,
              input: aiInput,
              reasoning: {
                effort: "none",
              },
              max_output_tokens: 300,
              store: false,
            }),
          }
        );

        const aiResult: OpenAIResponse =
          await openAiResponse.json();

        if (!openAiResponse.ok) {
          console.error(
            "Error de OpenAI:",
            JSON.stringify(aiResult, null, 2)
          );
        } else {
          const generatedText =
            extractOpenAIText(aiResult);

          if (generatedText) {
            replyText = generatedText;
          }
        }
      } catch (error) {
        console.error(
          "Error conectando con OpenAI:",
          error
        );
      }
    } else {
      console.log(
        "IA no disponible; usando fallback."
      );
    }

    // ===================================================
    // 8. ENVIAR RESPUESTA POR WHATSAPP
    // ===================================================

    if (!whatsappToken) {
      console.error(
        "Falta WHATSAPP_ACCESS_TOKEN"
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

    const sendResult =
      await sendResponse.json();

    if (!sendResponse.ok) {
      console.error(
        "Error enviando WhatsApp:",
        JSON.stringify(sendResult, null, 2)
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

    // ===================================================
    // 9. GUARDAR RESPUESTA DE LA IA
    // ===================================================

    const outboundMessageId =
      sendResult?.messages?.[0]?.id;

    if (outboundMessageId) {
      const outboundRecord = {
        company_id: companyId,
        contact_id: contactId,
        conversation_id: conversationId,
        whatsapp_message_id:
          outboundMessageId,
        phone_number: message.from,
        contact_name: contactName,
        message_type: "text",
        message_text: replyText,
        direction: "outbound",
        status: "sent",
        raw_payload: sendResult,
      };

      const outboundResponse = await fetch(
        `${supabaseUrl}/rest/v1/messages` +
          `?on_conflict=whatsapp_message_id`,
        {
          method: "POST",
          headers: {
            ...supabaseHeaders,
            Prefer:
              "resolution=ignore-duplicates,return=minimal",
          },
          body: JSON.stringify(
            outboundRecord
          ),
        }
      );

      if (!outboundResponse.ok) {
        console.error(
          "Error guardando respuesta:",
          await outboundResponse.text()
        );
      }
    }

    console.log(
      "Respuesta procesada correctamente.",
      {
        companyId,
        contactId,
        conversationId,
        assistant:
          assistant?.name ?? "fallback",
        model: openAiModel,
      }
    );

    return Response.json(
      {
        received: true,
        saved: true,
        reply_sent: true,
        company_id: companyId,
        contact_id: contactId,
        conversation_id: conversationId,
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
