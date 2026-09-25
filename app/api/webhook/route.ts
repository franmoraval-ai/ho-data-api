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

    // Meta también envía estados de entrega, lectura, etc.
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

    // ---------------------------------------------------
    // 1. IDENTIFICAR EMPRESA Y NÚMERO DE WHATSAPP
    // ---------------------------------------------------

    const whatsappNumberResponse = await fetch(
      `${supabaseUrl}/rest/v1/whatsapp_numbers` +
        `?phone_number_id=eq.${encodeURIComponent(
          incomingPhoneNumberId
        )}` +
        `&active=eq.true` +
        `&select=id,company_id` +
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

    const contactName =
      value?.contacts?.[0]?.profile?.name ?? null;

    // ---------------------------------------------------
    // 2. CREAR O ACTUALIZAR CONTACTO
    // ---------------------------------------------------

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
      const errorText =
        await contactResponse.text();

      console.error(
        "Error creando/actualizando contacto:",
        errorText
      );

      return Response.json(
        {
          received: false,
          error: "Contact upsert failed",
        },
        { status: 500 }
      );
    }

    const contacts = await contactResponse.json();
    const contactId = contacts?.[0]?.id;

    if (!contactId) {
      console.error(
        "No se obtuvo contact_id"
      );

      return Response.json(
        {
          received: false,
          error: "Contact ID missing",
        },
        { status: 500 }
      );
    }

    // ---------------------------------------------------
    // 3. CREAR O ACTUALIZAR CONVERSACIÓN
    // ---------------------------------------------------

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
          last_message_at:
            new Date().toISOString(),
          updated_at:
            new Date().toISOString(),
        }),
      }
    );

    if (!conversationResponse.ok) {
      const errorText =
        await conversationResponse.text();

      console.error(
        "Error creando/actualizando conversación:",
        errorText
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
      console.error(
        "No se obtuvo conversation_id"
      );

      return Response.json(
        {
          received: false,
          error: "Conversation ID missing",
        },
        { status: 500 }
      );
    }

    // ---------------------------------------------------
    // 4. GUARDAR MENSAJE ENTRANTE
    // ---------------------------------------------------

    const incomingRecord = {
      company_id: companyId,
      contact_id: contactId,
      conversation_id: conversationId,
      whatsapp_message_id: message.id,
      phone_number: message.from,
      contact_name: contactName,
      message_type: message.type ?? null,
      message_text:
        extractMessageText(message),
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
      const errorText =
        await databaseResponse.text();

      console.error(
        "Error guardando mensaje entrante:",
        errorText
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
    // exactamente el mismo mensaje.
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

    console.log(
      "Mensaje guardado:",
      message.id,
      "Empresa:",
      companyId,
      "Contacto:",
      contactId,
      "Conversación:",
      conversationId
    );

    // ---------------------------------------------------
    // 5. RESPUESTA AUTOMÁTICA
    // ---------------------------------------------------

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

    const replyText =
      "Hola 👋 Soy el asistente de HO Data. Recibí tu mensaje correctamente.";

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
        "Error respondiendo por WhatsApp:",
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

    // ---------------------------------------------------
    // 6. GUARDAR MENSAJE SALIENTE
    // ---------------------------------------------------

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
            body: JSON.stringify(
              outboundRecord
            ),
          }
        );

      if (!outboundDatabaseResponse.ok) {
        const errorText =
          await outboundDatabaseResponse.text();

        console.error(
          "Error guardando respuesta:",
          errorText
        );
      }
    }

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
