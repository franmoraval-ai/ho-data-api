import type { SinpeEmailContent, SinpeParsedEvent } from "./types.ts";
import { extractPaymentRequestReference } from "./reference.ts";

const BANK_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:banco de costa rica|bcr)\b/i, "bcr"],
  [/\b(?:banco nacional(?: de costa rica)?|bncr)\b/i, "bn"],
  [/\b(?:bac credomatic|bac)\b/i, "bac"],
  [/\b(?:banco popular|popular)\b/i, "popular"],
  [/\bscotiabank\b/i, "scotiabank"],
  [/\bdavivienda\b/i, "davivienda"],
];

function firstCapture(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const value = pattern.exec(text)?.[1]?.trim();
    if (value) return value;
  }
  return null;
}

function parseAmount(raw: string | null) {
  if (!raw) return null;

  const compact = raw.replace(/\s/g, "");
  const lastComma = compact.lastIndexOf(",");
  const lastDot = compact.lastIndexOf(".");
  let normalized = compact;

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSeparator = lastComma > lastDot ? "," : ".";
    const thousandsSeparator = decimalSeparator === "," ? /\./g : /,/g;
    normalized = compact.replace(thousandsSeparator, "").replace(decimalSeparator, ".");
  } else if (lastComma >= 0 || lastDot >= 0) {
    const separator = lastComma >= 0 ? "," : ".";
    const decimalDigits = compact.length - compact.lastIndexOf(separator) - 1;
    normalized = decimalDigits === 2
      ? compact.replace(separator, ".")
      : compact.replace(new RegExp(`\\${separator}`, "g"), "");
  }

  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function parseTransactionDate(raw: string | null) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) {
    return null;
  }

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseGenericSinpeEmail(email: SinpeEmailContent): SinpeParsedEvent {
  const content = `${email.subject}\n${email.text}`;
  const bank = BANK_PATTERNS.find(([pattern]) => pattern.test(content))?.[1] ?? null;
  const amount = parseAmount(firstCapture(content, [
    /(?:monto|importe)(?:\s+recibido)?\s*:\s*(?:CRC|₡)\s*([\d.,]+)/i,
    /(?:CRC|₡)\s*([\d.,]+)\s*(?:recibido|depositado)/i,
  ]));
  const payerName = firstCapture(content, [
    /(?:nombre\s+del\s+(?:remitente|pagador)|remitente|pagador)\s*:\s*([^\r\n]+)/i,
  ]);
  const payerPhone = firstCapture(content, [
    /(?:tel[eé]fono\s+del\s+(?:remitente|pagador)|tel[eé]fono)\s*:\s*(\+?\d[\d -]{6,14}\d)/i,
  ]);
  const requestReference = extractPaymentRequestReference(content);
  const transactionId = firstCapture(content, [
    /(?:id|n[uú]mero|referencia)\s+(?:de\s+)?(?:transacci[oó]n|movimiento)\s*:\s*([A-Za-z0-9-]+)/i,
  ]);
  const transactionAt = parseTransactionDate(firstCapture(content, [
    /(?:fecha\s+(?:y\s+hora\s+)?de\s+(?:transacci[oó]n|movimiento)|fecha\s+y\s+hora)\s*:\s*([^\r\n]+)/i,
  ]));
  const confidence = Math.min(100,
    (bank ? 10 : 0) + (amount !== null ? 50 : 0) +
    (transactionId ? 20 : 0) + (requestReference ? 10 : 0) + (payerPhone ? 10 : 0) +
    (payerName ? 5 : 0) + (transactionAt ? 5 : 0)
  );

  return { bank, amount, payerName, payerPhone, requestReference, transactionId, transactionAt, confidence };
}
