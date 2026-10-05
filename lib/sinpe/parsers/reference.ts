const PAYMENT_REQUEST_REFERENCE_PATTERN = /\bSINPE-\d{8}-[A-Z0-9]{8}\b/i;

export function extractPaymentRequestReference(content: string) {
  return content.match(PAYMENT_REQUEST_REFERENCE_PATTERN)?.[0].toUpperCase() ?? null;
}