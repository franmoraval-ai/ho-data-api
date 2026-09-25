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

    return Response.json(
      { received: true },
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
