import { PUT as retryPendingWebhooks } from "../route";

export const maxDuration = 60;

export async function GET(request: Request) {
  return retryPendingWebhooks(request);
}