import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { hasValidWebhookSignature } from "../lib/webhook/signature.ts";

const body = JSON.stringify({ entry: [{ id: "event-1" }] });
const secret = "test-secret";
const signature = `sha256=${createHmac("sha256", secret)
  .update(body)
  .digest("hex")}`;

test("accepts a valid Meta webhook signature", () => {
  assert.equal(
    hasValidWebhookSignature(body, signature, secret),
    true
  );
});

test("rejects a tampered body", () => {
  assert.equal(
    hasValidWebhookSignature(`${body} `, signature, secret),
    false
  );
});

test("rejects a missing signature", () => {
  assert.equal(
    hasValidWebhookSignature(body, null, secret),
    false
  );
});
