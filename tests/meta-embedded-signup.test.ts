import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  createEmbeddedSignupState,
  decryptMetaAccessToken,
  encryptMetaAccessToken,
  getEmbeddedSignupCookieDomain,
  verifyEmbeddedSignupState,
  verifyMetaSignedRequest,
} from "../lib/meta/embedded-signup.ts";
import { discoverWhatsAppAssets } from "../lib/meta/graph.ts";

test("embedded signup shares its nonce only across HO Data production subdomains", () => {
  assert.equal(
    getEmbeddedSignupCookieDomain(
      "https://app.hodatalab.com/api/meta/embedded-signup/start",
      "https://hodatalab.com/api/meta/embedded-signup/callback"
    ),
    "hodatalab.com"
  );
  assert.equal(
    getEmbeddedSignupCookieDomain(
      "https://app.hodatalab.com/api/meta/embedded-signup/start",
      "https://app.hodatalab.com/api/meta/embedded-signup/callback"
    ),
    undefined
  );
  assert.equal(
    getEmbeddedSignupCookieDomain(
      "http://app.localhost:3000/api/meta/embedded-signup/start",
      "http://localhost:3000/api/meta/embedded-signup/callback"
    ),
    undefined
  );
  assert.equal(
    getEmbeddedSignupCookieDomain(
      "https://app.hodatalab.com/api/meta/embedded-signup/start",
      "https://example.com/api/meta/embedded-signup/callback"
    ),
    undefined
  );
});

test("embedded signup state rejects tampering and expiration", () => {
  const now = Date.now();
  const value = createEmbeddedSignupState({
    companyId: "company-1",
    userId: "user-1",
    nonce: "nonce-1",
    expiresAt: now + 60_000,
  }, "state-secret");

  assert.equal(verifyEmbeddedSignupState(value, "state-secret", now)?.companyId, "company-1");
  assert.equal(verifyEmbeddedSignupState(`${value}x`, "state-secret", now), null);
  assert.equal(verifyEmbeddedSignupState(value, "state-secret", now + 60_001), null);
});

test("Meta access tokens are encrypted with authenticated encryption", () => {
  const key = randomBytes(32).toString("base64");
  const encrypted = encryptMetaAccessToken("sensitive-token", key);

  assert.notEqual(encrypted.ciphertext, "sensitive-token");
  assert.equal(decryptMetaAccessToken(encrypted, key), "sensitive-token");
  assert.throws(() => decryptMetaAccessToken({
    ...encrypted,
    ciphertext: `${encrypted.ciphertext.slice(0, -2)}AA`,
  }, key));
});

test("Embedded Signup validates tenancy and stores tokens only as ciphertext", async () => {
  const [startRoute, callbackRoute, migration] = await Promise.all([
    readFile("app/api/meta/embedded-signup/start/route.ts", "utf8"),
    readFile("app/api/meta/embedded-signup/callback/route.ts", "utf8"),
    readFile("supabase/migrations/202609300010_whatsapp_embedded_signup.sql", "utf8"),
  ]);

  assert.match(startRoute, /canManageClients\(membership\)/);
  assert.match(startRoute, /\.eq\("id", companyId\)/);
  assert.match(startRoute, /featureType: "whatsapp_business_app_onboarding"/);
  assert.match(startRoute, /sessionInfoVersion: "3"/);
  assert.match(callbackRoute, /isPublicHostname\(hostname\)/);
  assert.match(callbackRoute, /getApplicationOrigin\(hostname, request\.nextUrl\.origin\)/);
  assert.match(callbackRoute, /membership\.userId !== state\.userId/);
  assert.match(callbackRoute, /encryptMetaAccessToken\(token\.access_token/);
  assert.doesNotMatch(callbackRoute, /target_access_token/);
  assert.match(migration, /token_ciphertext text not null/);
  assert.match(migration, /existing_company_id <> target_company_id/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
});

test("Embedded Signup discovers WABAs, imports numbers, and subscribes webhooks", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ method: string; url: string }> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ method: init?.method ?? "GET", url });
    if (url.includes("/debug_token")) {
      return Response.json({
        data: {
          scopes: ["whatsapp_business_management"],
          granular_scopes: [{
            scope: "whatsapp_business_management",
            target_ids: ["waba-1"],
          }],
        },
      });
    }
    if (url.includes("/waba-1/phone_numbers")) {
      return Response.json({ data: [{
        id: "phone-1",
        display_phone_number: "+506 8000 0000",
        verified_name: "Cliente",
      }] });
    }
    if (url.includes("/waba-1/subscribed_apps")) {
      return Response.json({ success: true });
    }
    return Response.json({ id: "waba-1", name: "Cliente WABA" });
  };

  try {
    const result = await discoverWhatsAppAssets({
      apiVersion: "v26.0",
      appId: "app-1",
      appSecret: "secret-1",
      accessToken: "token-1",
    });
    assert.equal(result.assets[0]?.phones[0]?.id, "phone-1");
    assert.equal(requests.find((request) => request.url.includes("subscribed_apps"))?.method, "POST");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Meta signed requests require a valid app-secret signature", () => {
  const payload = Buffer.from(JSON.stringify({
    algorithm: "HMAC-SHA256",
    user_id: "meta-user-1",
  })).toString("base64url");
  const signature = createHmac("sha256", "app-secret")
    .update(payload)
    .digest("base64url");

  assert.equal(
    verifyMetaSignedRequest(`${signature}.${payload}`, "app-secret")?.user_id,
    "meta-user-1"
  );
  assert.equal(verifyMetaSignedRequest(`${signature}.${payload}x`, "app-secret"), null);
});