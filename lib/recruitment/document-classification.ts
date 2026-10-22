export type RecruitmentDocumentKind =
  | "identity_front"
  | "identity_back"
  | "criminal_record"
  | "resume";

export function classifyRecruitmentDocument(value: string): RecruitmentDocumentKind | null {
  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(cv|curriculum|curriculo|hoja de vida)\b/.test(normalized)) return "resume";
  if (/\b(delincuencia|antecedentes|record criminal|hoja penal)\b/.test(normalized)) return "criminal_record";
  if (/\b(cedula|identificacion|documento de identidad)\b/.test(normalized) &&
      /\b(frente|frontal|anverso|adelante|delante)\b/.test(normalized)) return "identity_front";
  if (/\b(cedula|identificacion|documento de identidad)\b/.test(normalized) &&
      /\b(atras|reverso|posterior|detras)\b/.test(normalized)) return "identity_back";
  return null;
}
