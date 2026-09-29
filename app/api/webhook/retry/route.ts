import { hasValidCronAuthorization } from "@/lib/webhook/inbox";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");

  if (!hasValidCronAuthorization(authorization)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const response = await fetch(new URL("/api/webhook", request.url), {
    method: "PUT",
    headers: { Authorization: authorization ?? "" },
    cache: "no-store",
  });

  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}