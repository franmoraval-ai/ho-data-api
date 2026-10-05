import type { SinpeEmailContent, SinpeParsedEvent } from "./types.ts";
import { extractPaymentRequestReference } from "./reference.ts";

function capture(text: string, pattern: RegExp) {
  return pattern.exec(text)?.[1]?.trim() ?? null;
}

function amount(value: string | null) {
  if (!value) return null;
  const normalized = value.replace(/,/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function transactionDate(value: string | null) {
  const match = value?.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+(AM|PM)$/i);
  if (!match) return null;
  const [, day, month, year, rawHour, minute, second, period] = match;
  let hour = Number(rawHour) % 12;
  if (period.toUpperCase() === "PM") hour += 12;
  const parsed = new Date(`${year}-${month}-${day}T${String(hour).padStart(2, "0")}:${minute}:${second}-06:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parsePopularSinpeEmail(email: SinpeEmailContent): SinpeParsedEvent {
  const content = `${email.subject}\n${email.text}`;
  const parsedAmount = amount(capture(content, /Monto\s+Neto\s*:\s*(?:CRC|₡)?\s*([\d,.]+)/i));
  const payerName = capture(
    content,
    /Nombre\s+Origen\s*:\s*(.+?)(?=\s+(?:Nombre\s+Destino|Tel[eé]fono\s+Destino|Monto\s+Neto|Moneda)\s*:|[\r\n]|$)/i
  );
  const requestReference = extractPaymentRequestReference(content);
  const transactionId = capture(content, /Referencia\s+SINPE\s*:\s*([A-Za-z0-9-]+)/i);
  const transactionAt = transactionDate(capture(
    content,
    /Fecha\s*:\s*(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2}\s+(?:AM|PM))/i
  ));
  const confidence = Math.min(100,
    10 + (parsedAmount !== null ? 50 : 0) + (transactionId ? 20 : 0) +
    (requestReference ? 10 : 0) +
    (payerName ? 5 : 0) + (transactionAt ? 5 : 0)
  );

  return {
    bank: "popular",
    amount: parsedAmount,
    payerName,
    payerPhone: null,
    requestReference,
    transactionId,
    transactionAt,
    confidence,
  };
}