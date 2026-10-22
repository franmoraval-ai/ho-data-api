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


export function extractCandidateContextFromConversation(
  turns: Array<{ direction?: string | null; message_text?: string | null }>
) {
  const data: Record<string, string | null> = {};
  let pendingField: "name" | "location" | "experience" | null = null;

  for (const turn of turns) {
    const text = turn.message_text?.trim();
    if (!text) continue;
    const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

    if (turn.direction === "outbound") {
      if (/nombre completo|cual es tu nombre|compart.*nombre/.test(normalized)) pendingField = "name";
      else if (/provincia.*canton.*distrito|donde viv|en que zona/.test(normalized)) pendingField = "location";
      else if (/experiencia.*seguridad|has trabajado.*seguridad|ya tenes experiencia/.test(normalized)) pendingField = "experience";
      continue;
    }

    if (turn.direction !== "inbound" || !pendingField) continue;
    if (pendingField === "name") {
      const parsed = splitCandidateName(text);
      if (parsed) {
        data.first_name = parsed.firstName;
        data.last_name = parsed.lastName;
      }
    } else if (pendingField === "location") {
      const locationParts = text
        .replace(/[.]+/g, " ")
        .split(/[\n,;]+/)
        .map((part) => part.replace(/[^\p{L}\p{M}' -]/gu, " ").replace(/\s+/g, " ").trim())
        .filter(Boolean);
      if (locationParts.length >= 2) {
        data.province = locationParts[0];
        data.canton = locationParts[1];
      } else if (locationParts[0]) {
        data.district = locationParts[0];
      }
    } else if (pendingField === "experience" && text.length >= 8) {
      data.experience_summary = text;
    }
    pendingField = null;
  }

  const explicitName = extractCandidateNameFromMessages(
    turns.filter((turn) => turn.direction === "inbound").map((turn) => turn.message_text)
  );
  if (!data.first_name && explicitName) {
    data.first_name = explicitName.firstName;
    data.last_name = explicitName.lastName;
  }
  return data;
}
