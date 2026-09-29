export const hrDocumentTypes = [
  "contract",
  "identification",
  "resume",
  "certificate",
  "other",
] as const;

export type HrDocumentType = (typeof hrDocumentTypes)[number];

export const maxHrDocumentBytes = 3 * 1024 * 1024;

const extensionsByMime = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
} as const;

export type HrDocumentMime = keyof typeof extensionsByMime;

export function isHrDocumentMime(value: string): value is HrDocumentMime {
  return value in extensionsByMime;
}

export function hrDocumentExtension(mime: HrDocumentMime) {
  return extensionsByMime[mime];
}

export function cleanHrDocumentName(value: string) {
  const baseName = value.split(/[\\/]/).pop() ?? "documento";
  return baseName.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 180) || "documento";
}

export async function hasValidHrDocumentSignature(file: File) {
  if (!isHrDocumentMime(file.type)) return false;

  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (file.type === "application/pdf") {
    return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  }
  if (file.type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}