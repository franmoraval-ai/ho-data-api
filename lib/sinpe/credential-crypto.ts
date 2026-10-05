import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

type EncryptedCredential = {
  ciphertext: string;
  iv: string;
  authTag: string;
};

function decodeKey(keyBase64: string) {
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== 32) {
    throw new Error("SINPE_CREDENTIAL_ENCRYPTION_KEY_INVALID");
  }
  return key;
}

export function encryptSinpeCredential(
  value: string,
  keyBase64: string
): EncryptedCredential {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", decodeKey(keyBase64), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptSinpeCredential(
  encrypted: EncryptedCredential,
  keyBase64: string
) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    decodeKey(keyBase64),
    Buffer.from(encrypted.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}