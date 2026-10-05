import { createHash } from "node:crypto";

export interface SinpeMessageFingerprintInput {
  aliasKey: string;
  subject: string;
  text: string;
}

function normalizeForHash(value: string) {
  return value.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
}

export function createSinpeRawHash(input: SinpeMessageFingerprintInput) {
  const relevantContent = [
    input.aliasKey.toLowerCase(),
    normalizeForHash(input.subject),
    normalizeForHash(input.text),
  ].join("\n");

  return createHash("sha256").update(relevantContent).digest("hex");
}
