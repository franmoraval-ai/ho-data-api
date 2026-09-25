function extractMessageText(message: any) {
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
    console.log("Webhook verificado correctamente");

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
    const message = value?.messages?.[0];

    // Algunos webhooks son estados, verificaciones u otros eventos.
    // Por ahora solo guardamos mensajes entrantes.
    if (!message) {
      return Response.json(
        { received: true, ignored: true },
        { status: 200 }
      );
    }

    const contact = value?.contacts?.[0];

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecretKey) {
      console.error("Faltan variables de Supabase");

      return Response.json(
        { received: false, error: "Supabase config missing" },
        { status: 500 }
      );
    }

    const record = {
      whatsapp_message_id: message.id,
      phone_number: message.from ?? null,
      contact_name: contact?.profile?.name ?? null,
      message_type: message.type ?? null,
      message_text: extractMessageText(message),
      direction: "inbound",
      status: "received",
      raw_payload: body,
    };

    const response = await fetch(
      `${supabaseUrl}/rest/v1/messages?on_conflict=whatsapp_message_id`,
      {
        method: "POST",
        headers: {
          apikey: supabaseSecretKey,
          Authorization: `Bearer ${supabaseSecretKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify(record),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error("Error guardando en Supabase:", errorText);

      return Response.json(
        { received: false, error: "Database insert failed" },
        { status: 500 }
      );
    }

    console.log("Mensaje guardado en Supabase:", message.id);

    return Response.json(
      { received: true, saved: true },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error procesando webhook:", error);

    return Response.json(
      { received: false },
      { status: 400 }
    );
  }
}
