export type CandidateName = { firstName: string; lastName: string | null };

export function extractCandidateNameFromMessages(messages: Array<string | null | undefined>): CandidateName | null {
  for (const rawMessage of [...messages].reverse()) {
    if (!rawMessage) continue;
    const compact = rawMessage.replace(/\s+/g, " ").trim();
    const explicit = compact.match(/\b(?:mi nombre es|me llamo|soy)\s+([\p{L}\p{M}' -]{2,100})/iu);
    const withIdentification = compact.match(
      /^([\p{L}\p{M}' -]{2,100}?)\s+(?:ced(?:ula)?\s*[:.#-]?\s*)?(?:\d[\s-]?){9,15}$/iu
    );
    const candidate = (explicit?.[1] ?? withIdentification?.[1] ?? "")
      .replace(/\b(?:ced(?:ula)?)\b.*$/iu, "")
      .trim();
    const parsed = splitCandidateName(candidate);
    if (parsed) return parsed;
  }
  return null;
}

export function splitCandidateName(value: string | null | undefined): CandidateName | null {
  const cleaned = (value ?? "")
    .replace(/[^\p{L}\p{M}' -]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const words = cleaned.split(" ");
  if (words.length > 6) return null;
  const normalized = cleaned.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(hola|buenas|vacante|trabajo|empleo|oficial|seguridad|informacion|consulta)\b/.test(normalized)) {
    return null;
  }
  if (words.length === 1) return { firstName: words[0], lastName: null };
  const surnameStart = words.length >= 3 ? words.length - 2 : 1;
  return {
    firstName: words.slice(0, surnameStart).join(" "),
    lastName: words.slice(surnameStart).join(" "),
  };
}
