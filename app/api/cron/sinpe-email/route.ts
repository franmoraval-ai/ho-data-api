import { hasValidSinpeCronAuthorization } from "@/lib/sinpe/authorization";
import { syncSinpeMailbox } from "@/lib/sinpe/mailbox";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!hasValidSinpeCronAuthorization(request.headers.get("authorization"))) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    return Response.json(await syncSinpeMailbox());
  } catch (error) {
    console.error("SINPE mailbox synchronization failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return Response.json(
      { error: "SINPE mailbox synchronization failed" },
      { status: 500 }
    );
  }
}
