export const maxCaseDocumentBytes = 10 * 1024 * 1024;

const extensionsByMime = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type CaseDocumentMime = keyof typeof extensionsByMime;

export function isCaseDocumentMime(value: string): value is CaseDocumentMime {
  return value in extensionsByMime;
}

export function caseDocumentExtension(mime: CaseDocumentMime) {
  return extensionsByMime[mime];
}

export function cleanCaseDocumentName(value: string) {
  const baseName = value.split(/[\\/]/).pop() ?? "documento";
  return baseName.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 180) || "documento";
}

export async function hasValidCaseDocumentSignature(file: File) {
  if (!isCaseDocumentMime(file.type)) return false;

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (file.type === "application/pdf") {
    return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  }
  if (file.type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (file.type === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}