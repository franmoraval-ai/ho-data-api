import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

export function hasValidWebhookSignature(
  rawBody: string,
  signature: string | null,
  appSecret: string
) {
  if (!signature) {
    return false;
  }

  const expectedSignature = `sha256=${createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex")}`;
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  return (
    signatureBuffer.length === expectedBuffer.length &&
    timingSafeEqual(signatureBuffer, expectedBuffer)
  );
}
