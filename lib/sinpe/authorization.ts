import { timingSafeEqual } from "node:crypto";

export function hasValidSinpeCronAuthorization(authorization: string | null) {
  const secret = process.env.CRON_SECRET;
  const provided = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  if (!secret || !provided) return false;

  const expectedBuffer = Buffer.from(secret);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer);
}
