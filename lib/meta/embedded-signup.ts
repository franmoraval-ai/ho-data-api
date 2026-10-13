import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type EmbeddedSignupState = {
  companyId: string;
  userId: string;
  nonce: string;
  expiresAt: number;
};

function stateSignature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function getEmbeddedSignupCookieDomain(
  requestUrl: string,
  redirectUri: string
) {
  const requestHostname = new URL(requestUrl).hostname.toLowerCase();
  const redirectHostname = new URL(redirectUri).hostname.toLowerCase();
  const productionDomain = "hodatalab.com";
  const belongsToProductionDomain = (hostname: string) =>
    hostname === productionDomain || hostname.endsWith(`.${productionDomain}`);

  if (
    requestHostname !== redirectHostname &&
    belongsToProductionDomain(requestHostname) &&
    belongsToProductionDomain(redirectHostname)
  ) {
    return productionDomain;
  }

  return undefined;
}

export function createEmbeddedSignupState(
  state: EmbeddedSignupState,
  secret: string
) {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${stateSignature(payload, secret)}`;
}

export function verifyEmbeddedSignupState(
  value: string,
  secret: string,
  now = Date.now()
): EmbeddedSignupState | null {
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) return null;

  const expected = Buffer.from(stateSignature(payload, secret));
  const provided = Buffer.from(signature);
  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) return null;

  try {
    const state = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Partial<EmbeddedSignupState>;
    if (
      typeof state.companyId !== "string" ||
      typeof state.userId !== "string" ||
      typeof state.nonce !== "string" ||
      typeof state.expiresAt !== "number" ||
      state.expiresAt < now
    ) return null;
    return state as EmbeddedSignupState;
  } catch {
    return null;
  }
}

export function encryptMetaAccessToken(token: string, keyBase64: string) {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) {
    throw new Error("META_TOKEN_ENCRYPTION_KEY must contain 32 base64-encoded bytes");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptMetaAccessToken(
  encrypted: { ciphertext: string; iv: string; authTag: string },
  keyBase64: string
) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(keyBase64, "base64"),
    Buffer.from(encrypted.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function verifyMetaSignedRequest(
  value: string,
  appSecret: string
): Record<string, unknown> | null {
  const [encodedSignature, payload, extra] = value.split(".");
  if (!encodedSignature || !payload || extra) return null;

  const expected = createHmac("sha256", appSecret).update(payload).digest();
  const provided = Buffer.from(encodedSignature, "base64url");
  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Record<string, unknown>;
    return parsed.algorithm === "HMAC-SHA256" ? parsed : null;
  } catch {
    return null;
  }
}