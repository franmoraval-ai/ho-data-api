import assert from "node:assert/strict";
import test from "node:test";

import { sinpeEmailText } from "../lib/sinpe/email-content.ts";
import { matchPaymentRequests, type PendingPaymentRequest } from "../lib/sinpe/matcher.ts";
import { parseSinpeEmail, type SinpeParsedEvent } from "../lib/sinpe/parsers/index.ts";

const NOW = new Date("2026-10-05T12:00:00Z");
const event: SinpeParsedEvent = {
  bank: "bcr",
  amount: 12500,
  payerName: "Ana Pérez",
  payerPhone: "+506 8888-8888",
  requestReference: null,
  transactionId: "ABC-123",
  transactionAt: NOW,
  confidence: 90,
};

function request(overrides: Partial<PendingPaymentRequest> = {}): PendingPaymentRequest {
  return {
    id: "request-1",
    companyId: "company-1",
    reference: "SINPE-20261005-ABC12345",
    amount: "12500.00",
    payerPhone: "88888888",
    payerName: "Ana Perez",
    status: "pending",
    expiresAt: "2026-10-06T12:00:00Z",
    ...overrides,
  };
}

test("unknown bank remains unknown while verifiable fields are parsed", () => {
  const parsed = parseSinpeEmail({
    subject: "Confirmación SINPE",
    text: "Monto recibido: CRC 12,500.00\nRemitente: Ana Pérez",
  });
  assert.equal(parsed.bank, null);
  assert.equal(parsed.amount, 12500);
  assert.equal(parsed.payerName, "Ana Pérez");
});

test("invalid email does not invent payment data", () => {
  const parsed = parseSinpeEmail({ subject: "Hola", text: "Mensaje sin datos" });
  assert.deepEqual(parsed, {
    bank: null, amount: null, payerName: null, payerPhone: null,
    requestReference: null, transactionId: null, transactionAt: null, confidence: 0,
  });
});

test("Banco Popular incoming SINPE format is parsed", () => {
  const parsed = parseSinpeEmail({
    subject: "Transacción SINPE",
    text: [
      "Referencia SINPE: 2026100515283000626028044",
      "Fecha: 05/10/2026 01:35:05 PM",
      "Nombre Origen: JEANBASIL SOLUTIONS INC SOCIEDAD ANONIMA",
      "Nombre Destino: FRANCISCO JAVIER MORA VALVERDE",
      "Teléfono Destino: 89745836",
      "Monto Neto: 1,000.00",
      "Detalle: SINPE-20261005-ABC12345",
      "Moneda: CRC",
    ].join("\n"),
  }, "banco popular");

  assert.equal(parsed.bank, "popular");
  assert.equal(parsed.amount, 1000);
  assert.equal(parsed.payerName, "JEANBASIL SOLUTIONS INC SOCIEDAD ANONIMA");
  assert.equal(parsed.payerPhone, null);
  assert.equal(parsed.requestReference, "SINPE-20261005-ABC12345");
  assert.equal(parsed.transactionId, "2026100515283000626028044");
  assert.equal(parsed.transactionAt?.toISOString(), "2026-10-05T19:35:05.000Z");
});

test("Banco Popular HTML-only email is converted before parsing", () => {
  const text = sinpeEmailText({
    text: undefined,
    html: `
      <table>
        <tr><td>Referencia SINPE:</td><td>2026100515283000626028044</td></tr>
        <tr><td>Nombre Origen:</td><td>JEANBASIL SOLUTIONS INC SOCIEDAD ANONIMA</td></tr>
        <tr><td>Monto Neto:</td><td>1,000.00</td></tr>
        <tr><td>Detalle:</td><td>SINPE-20261005-ABC12345</td></tr>
      </table>
    `,
  });
  const parsed = parseSinpeEmail({ subject: "Transacción SINPE", text }, "popular");

  assert.equal(parsed.amount, 1000);
  assert.equal(parsed.payerName, "JEANBASIL SOLUTIONS INC SOCIEDAD ANONIMA");
  assert.equal(parsed.transactionId, "2026100515283000626028044");
  assert.equal(parsed.requestReference, "SINPE-20261005-ABC12345");
});

test("payment detail reference resolves duplicate amounts", () => {
  const result = matchPaymentRequests(
    { ...event, requestReference: "SINPE-20261005-ABC12345" },
    [request(), request({ id: "request-2", reference: "SINPE-20261005-DEF67890" })],
    "company-1",
    NOW
  );

  assert.equal(result.status, "matched");
  assert.equal(result.matchedRequestId, "request-1");
});

test("payment detail reference cannot match another request with the same amount", () => {
  const result = matchPaymentRequests(
    { ...event, requestReference: "SINPE-20261005-NOTFOUND" },
    [request()],
    "company-1",
    NOW
  );

  assert.equal(result.status, "unmatched");
});

test("one compatible payment request matches", () => {
  const result = matchPaymentRequests(event, [request()], "company-1", NOW);
  assert.equal(result.status, "matched");
  assert.equal(result.matchedRequestId, "request-1");
  assert.equal(result.confidence, 100);
});

test("multiple compatible payments require review", () => {
  const result = matchPaymentRequests(event, [request(), request({ id: "request-2" })], "company-1", NOW);
  assert.equal(result.status, "review");
  assert.equal(result.matchedRequestId, null);
});

test("no compatible payment remains unmatched", () => {
  assert.equal(matchPaymentRequests(event, [], "company-1", NOW).status, "unmatched");
});

test("expired payments are excluded", () => {
  const result = matchPaymentRequests(event, [request({ expiresAt: "2026-10-05T11:59:59Z" })], "company-1", NOW);
  assert.equal(result.status, "unmatched");
});

test("payments from another company are excluded", () => {
  assert.equal(matchPaymentRequests(event, [request()], "company-2", NOW).status, "unmatched");
});

test("payments with another amount are excluded", () => {
  const result = matchPaymentRequests(event, [request({ amount: "12501.00" })], "company-1", NOW);
  assert.equal(result.status, "unmatched");
});
