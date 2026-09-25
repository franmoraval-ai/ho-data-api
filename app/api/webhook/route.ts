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
  switch (message?.type) {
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

    // Meta también envía estados de entrega, lectura y otros eventos.
    if (!message?.id) {
      return Response.json(
        {
          received: true,
          ignored: true,
        },
        { status: 200 }
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;
    const whatsappToken = process.env.WHATSAPP_ACCESS_TOKEN;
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

    /*
     * Este dato viene dentro del webhook de Meta.
     * Nos dice a cuál número empresarial llegó el mensaje.
     */
    const incomingPhoneNumberId =
      value?.metadata?.phone_number_id;

    if (!incomingPhoneNumberId) {
      console.error(
        "El webhook no contiene metadata.phone_number_id"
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

    /*
     * Buscamos qué empresa es propietaria de ese número.
     */
    const companyResponse = await fetch(
      `${supabaseUrl}/rest/v1/whatsapp_numbers` +
        `?phone_number_id=eq.${encodeURIComponent(
          incomingPhoneNumberId
        )}` +
        `&active=eq.true` +
        `&select=company_id` +
        `&limit=1`,
      {
        method: "GET",
        headers: supabaseHeaders,
      }
    );

    if (!companyResponse.ok) {
      const errorText = await companyResponse.text();

      console.error(
        "Error buscando empresa:",
        errorText
      );

      return Response.json(
        {
          received: false,
          error: "Company lookup failed",
        },
        { status: 500 }
      );
    }

    const companies = await companyResponse.json();

    if (!Array.isArray(companies) || companies.length === 0) {
      console.error(
        "Número de WhatsApp sin empresa asignada:",
        incomingPhoneNumberId
      );

      /*
       * Importante:
       * NO asignamos el mensaje a otra empresa por defecto.
       * Esto evita mezclar información entre clientes.
       */
      return Response.json(
        {
          received: true,
          ignored: true,
          reason: "company not found",
        },
        { status: 200 }
      );
    }

    const companyId = companies[0].company_id;

    console.log(
      "Empresa identificada:",
      companyId
    );

    const contact = value?.contacts?.[0];

    const incomingRecord = {
      company_id: companyId,
      whatsapp_message_id: message.id,
      phone_number: message.from ?? null,
      contact_name:
        contact?.profile?.name ?? null,
      message_type: message.type ?? null,
      message_text: extractMessageText(message),
      direction: "inbound",
      status: "received",
      raw_payload: body,
    };

    /*
     * Guardamos el mensaje recibido.
     */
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
      const errorText = await databaseResponse.text();

      console.error(
        "Error guardando mensaje entrante:",
        errorText
      );

      return Response.json(
        {
          received: false,
          error: "Database insert failed",
        },
        { status: 500 }
      );
    }

    const insertedRows =
      await databaseResponse.json();

    /*
     * Meta puede reenviar un webhook.
     * Si el mensaje ya existe no respondemos dos veces.
     */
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
      "Mensaje guardado en Supabase:",
      message.id
    );

    if (!whatsappToken || !message.from) {
      console.error(
        "Falta configuración para responder por WhatsApp"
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

    /*
     * Respondemos usando EL MISMO número al que
     * escribió el cliente.
     *
     * Ya no usamos un Phone Number ID fijo.
     */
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

    console.log(
      "Respuesta enviada por WhatsApp:",
      JSON.stringify(sendResult, null, 2)
    );

    /*
     * Guardamos también la respuesta saliente
     * dentro de la MISMA empresa.
     */
    const outboundMessageId =
      sendResult?.messages?.[0]?.id;

    if (outboundMessageId) {
      const outboundRecord = {
        company_id: companyId,
        whatsapp_message_id:
          outboundMessageId,
        phone_number: message.from,
        contact_name:
          contact?.profile?.name ?? null,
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
          "Error guardando mensaje saliente:",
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
