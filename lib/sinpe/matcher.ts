import type { SinpeParsedEvent } from "./parsers/types.ts";

export interface PendingPaymentRequest {
  id: string;
  companyId: string;
  reference: string;
  amount: number | string;
  payerPhone: string | null;
  payerName: string | null;
  status: string;
  expiresAt: Date | string | null;
}

export interface SinpeMatchResult {
  status: "unmatched" | "matched" | "review";
  matchedRequestId: string | null;
  confidence: number;
  candidateIds: string[];
}

function monetaryCents(value: number | string) {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

function normalizePhone(value: string | null) {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length > 8 && digits.startsWith("506") ? digits.slice(3) : digits;
}

function normalizeName(value: string | null) {
  return value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("es-CR") || null;
}

export function matchPaymentRequests(
  event: SinpeParsedEvent,
  requests: PendingPaymentRequest[],
  companyId: string,
  now = new Date()
): SinpeMatchResult {
  const eventAmount = event.amount === null ? null : monetaryCents(event.amount);
  if (eventAmount === null) {
    return { status: "review", matchedRequestId: null, confidence: event.confidence, candidateIds: [] };
  }

  const candidates = requests.filter((request) => {
    const expiresAt = request.expiresAt ? new Date(request.expiresAt) : null;
    return request.companyId === companyId &&
      request.status === "pending" &&
      (!expiresAt || expiresAt.getTime() > now.getTime()) &&
      (!event.requestReference || request.reference === event.requestReference) &&
      monetaryCents(request.amount) === eventAmount;
  });

  if (candidates.length === 0) {
    return { status: "unmatched", matchedRequestId: null, confidence: event.confidence, candidateIds: [] };
  }

  if (candidates.length > 1) {
    return {
      status: "review",
      matchedRequestId: null,
      confidence: event.confidence,
      candidateIds: candidates.map((request) => request.id),
    };
  }

  const [candidate] = candidates;
  const phoneMatches = normalizePhone(event.payerPhone) !== null &&
    normalizePhone(event.payerPhone) === normalizePhone(candidate.payerPhone);
  const nameMatches = normalizeName(event.payerName) !== null &&
    normalizeName(event.payerName) === normalizeName(candidate.payerName);
  const referenceMatches = event.requestReference === candidate.reference;

  return {
    status: "matched",
    matchedRequestId: candidate.id,
    confidence: Math.min(100, Math.max(70, event.confidence) +
      (referenceMatches ? 30 : 0) + (phoneMatches ? 20 : 0) + (nameMatches ? 10 : 0)),
    candidateIds: [candidate.id],
  };
}
