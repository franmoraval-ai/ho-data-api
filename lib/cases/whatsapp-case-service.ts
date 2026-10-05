import {
  detectArmedService,
  detectWhatsAppCaseProcess,
  getWhatsAppCaseRequirements,
  type WhatsAppCaseProcessType,
} from "./whatsapp-intake";

type EnsureWhatsAppCaseOptions = {
  applicantName: string | null;
  applicantPhone: string;
  companyId: string;
  contactId: string;
  conversationId: string;
  hasMedia: boolean;
  headers: Record<string, string>;
  incomingText: string | null;
  supabaseUrl: string;
};

export type WhatsAppCaseRecord = {
  id: string;
  process_type: WhatsAppCaseProcessType;
  status: string;
  requirements: WhatsAppCaseRequirementRecord[];
};

export type WhatsAppCaseRequirementRecord = {
  id: string;
  requirement_key: string;
  label: string;
  required: boolean;
  status: string;
  position: number;
};

const officialSources = [
  "https://www.controlpas.go.cr",
  "https://www.seguridadpublica.go.cr/tramites_servicios/seguridad_privada.aspx",
  "https://apcd.seguridadpublica.go.cr/tramites_servicios/manuales/controlpas/Manual_para_Agencias_de_Seguridad_Privada.pdf",
];

async function seedRequirements(
  options: EnsureWhatsAppCaseOptions,
  caseFileId: string,
  processType: WhatsAppCaseProcessType
) {
  const requirements = getWhatsAppCaseRequirements(processType).map((requirement, position) => ({
    company_id: options.companyId,
    case_file_id: caseFileId,
    requirement_key: requirement.key,
    label: requirement.label,
    required: requirement.required,
    status: "missing",
    position,
  }));
  if (!requirements.length) return;

  const response = await fetch(
    `${options.supabaseUrl}/rest/v1/case_requirements?on_conflict=company_id,case_file_id,requirement_key`,
    {
      method: "POST",
      headers: { ...options.headers, Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(requirements),
    }
  );
  if (!response.ok) throw new Error(`Case requirement seed failed: ${response.status}`);
}

async function loadRequirements(options: EnsureWhatsAppCaseOptions, caseFileId: string) {
  const response = await fetch(
    `${options.supabaseUrl}/rest/v1/case_requirements` +
      `?company_id=eq.${encodeURIComponent(options.companyId)}` +
      `&case_file_id=eq.${encodeURIComponent(caseFileId)}` +
      `&select=id,requirement_key,label,required,status,position` +
      `&order=position.asc`,
    { headers: options.headers }
  );
  if (!response.ok) throw new Error(`Case requirement lookup failed: ${response.status}`);
  return (await response.json()) as WhatsAppCaseRequirementRecord[];
}

async function recordArmedService(
  options: EnsureWhatsAppCaseOptions,
  caseFileId: string,
  armedService: boolean | null
) {
  if (armedService === null) return;
  const response = await fetch(
    `${options.supabaseUrl}/rest/v1/case_requirements` +
      `?company_id=eq.${encodeURIComponent(options.companyId)}` +
      `&case_file_id=eq.${encodeURIComponent(caseFileId)}` +
      `&requirement_key=in.(examen_armas,portacion_vigente)`,
    {
      method: "PATCH",
      headers: { ...options.headers, Prefer: "return=minimal" },
      body: JSON.stringify({
        required: armedService,
        status: armedService ? "missing" : "not_applicable",
        review_note: armedService
          ? "La persona indicó que trabajará con arma."
          : "La persona indicó que trabajará sin arma.",
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!response.ok) throw new Error(`Armed service update failed: ${response.status}`);
}

export async function ensureWhatsAppCase(
  options: EnsureWhatsAppCaseOptions
): Promise<WhatsAppCaseRecord | null> {
  const detectedProcess = options.incomingText
    ? detectWhatsAppCaseProcess(options.incomingText)
    : null;
  const selectedProcess = detectedProcess ?? (options.hasMedia ? "otro" : null);
  const armedService = options.incomingText ? detectArmedService(options.incomingText) : null;

  const lookup = await fetch(
    `${options.supabaseUrl}/rest/v1/case_files` +
      `?company_id=eq.${encodeURIComponent(options.companyId)}` +
      `&conversation_id=eq.${encodeURIComponent(options.conversationId)}` +
      `&status=not.in.(completed,cancelled)` +
      `&select=id,process_type,status` +
      `&order=created_at.desc&limit=20`,
    { headers: options.headers }
  );
  if (!lookup.ok) throw new Error(`Case lookup failed: ${lookup.status}`);

  const existingCases = (await lookup.json()) as Omit<WhatsAppCaseRecord, "requirements">[];
  const existing = existingCases.find((caseFile) => caseFile.status === "ready_to_submit")
    ?? existingCases[0]
    ?? null;
  if (existing) {
    if (existing.process_type === "otro" && detectedProcess && detectedProcess !== "otro") {
      const update = await fetch(
        `${options.supabaseUrl}/rest/v1/case_files?id=eq.${encodeURIComponent(existing.id)}` +
          `&company_id=eq.${encodeURIComponent(options.companyId)}`,
        {
          method: "PATCH",
          headers: { ...options.headers, Prefer: "return=minimal" },
          body: JSON.stringify({ process_type: detectedProcess, status: "collecting", updated_at: new Date().toISOString() }),
        }
      );
      if (!update.ok) throw new Error(`Case classification failed: ${update.status}`);
      await seedRequirements(options, existing.id, detectedProcess);
      await recordArmedService(options, existing.id, armedService);
      return {
        ...existing,
        process_type: detectedProcess,
        status: "collecting",
        requirements: await loadRequirements(options, existing.id),
      };
    }
    await seedRequirements(options, existing.id, existing.process_type);
    await recordArmedService(options, existing.id, armedService);
    return { ...existing, requirements: await loadRequirements(options, existing.id) };
  }

  if (!selectedProcess) return null;

  const create = await fetch(`${options.supabaseUrl}/rest/v1/case_files`, {
    method: "POST",
    headers: { ...options.headers, Prefer: "return=representation" },
    body: JSON.stringify({
      company_id: options.companyId,
      contact_id: options.contactId,
      conversation_id: options.conversationId,
      applicant_name: options.applicantName?.trim() || options.applicantPhone,
      applicant_phone: options.applicantPhone,
      process_type: selectedProcess,
      status: "collecting",
      source: "whatsapp",
      metadata: { official_sources: officialSources, official_sources_reviewed_at: "2026-10-02" },
    }),
  });
  if (!create.ok) throw new Error(`Case creation failed: ${create.status}`);

  const created = ((await create.json()) as Omit<WhatsAppCaseRecord, "requirements">[])?.[0];
  if (!created?.id) throw new Error("Case creation returned no ID");
  await seedRequirements(options, created.id, selectedProcess);
  await recordArmedService(options, created.id, armedService);
  return { ...created, requirements: await loadRequirements(options, created.id) };
}