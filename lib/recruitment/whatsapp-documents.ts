import {
  caseDocumentExtension,
  cleanCaseDocumentName,
  hasValidCaseDocumentSignature,
  isCaseDocumentMime,
  maxCaseDocumentBytes,
} from "@/lib/cases/documents";

type StoreRecruitmentDocumentOptions = {
  accessToken: string;
  apiVersion: string;
  applicationId: string;
  candidateId: string;
  companyId: string;
  fileName?: string;
  headers: Record<string, string>;
  mediaId: string;
  documentKind?: string | null;
  requirementId?: string | null;
  supabaseUrl: string;
  whatsappMessageId: string;
};

type MetaMediaMetadata = {
  url?: string;
  mime_type?: string;
  file_size?: number;
};

type VisionDocumentKind = "identity_front" | "identity_back" | "criminal_record" | "resume";

async function recognizeRecruitmentImage(bytes: ArrayBuffer, mimeType: string): Promise<VisionDocumentKind | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || !mimeType.startsWith("image/")) return null;
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_VISION_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-5.6-luna",
        input: [{ role: "user", content: [
          { type: "input_text", text: "Clasifica este documento de reclutamiento costarricense. Usa identity_front para el frente de una cédula, identity_back para el reverso, criminal_record para hoja de delincuencia, resume para currículum y unknown si no es inequívoco. No transcribas ni devuelvas datos personales." },
          { type: "input_image", image_url: `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}` },
        ] }],
        text: { format: { type: "json_schema", name: "recruitment_document_kind", strict: true, schema: {
          type: "object", additionalProperties: false,
          properties: { kind: { type: "string", enum: ["identity_front", "identity_back", "criminal_record", "resume", "unknown"] } },
          required: ["kind"],
        } } },
        max_output_tokens: 80,
        store: false,
      }),
    });
    if (!response.ok) return null;
    const payload = await response.json() as { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> };
    const text = payload.output_text ?? payload.output?.flatMap((item) => item.content ?? [])
      .find((item) => item.type === "output_text")?.text;
    if (!text) return null;
    const kind = (JSON.parse(text) as { kind?: string }).kind;
    return kind && kind !== "unknown" ? kind as VisionDocumentKind : null;
  } catch (error) {
    console.warn("Recruitment image recognition failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

export async function storeRecruitmentWhatsAppDocument(options: StoreRecruitmentDocumentOptions) {
  const existing = await fetch(
    `${options.supabaseUrl}/rest/v1/recruitment_candidate_documents` +
      `?whatsapp_message_id=eq.${encodeURIComponent(options.whatsappMessageId)}` +
      `&select=id&limit=1`,
    { headers: options.headers }
  );
  if (!existing.ok) throw new Error(`Recruitment document lookup failed: ${existing.status}`);
  if (((await existing.json()) as unknown[]).length) return true;

  const metadataResponse = await fetch(
    `https://graph.facebook.com/${options.apiVersion}/${encodeURIComponent(options.mediaId)}`,
    { headers: { Authorization: `Bearer ${options.accessToken}` } }
  );
  if (!metadataResponse.ok) throw new Error(`Meta media lookup failed: ${metadataResponse.status}`);
  const metadata = await metadataResponse.json() as MetaMediaMetadata;
  if (
    !metadata.url ||
    !metadata.mime_type ||
    !isCaseDocumentMime(metadata.mime_type) ||
    !metadata.file_size ||
    metadata.file_size > maxCaseDocumentBytes
  ) {
    throw new Error("Unsupported recruitment document");
  }

  const mediaResponse = await fetch(metadata.url, {
    headers: { Authorization: `Bearer ${options.accessToken}` },
  });
  if (!mediaResponse.ok) throw new Error(`Meta media download failed: ${mediaResponse.status}`);
  const bytes = await mediaResponse.arrayBuffer();
  const file = new File(
    [bytes],
    options.fileName ?? `documento.${caseDocumentExtension(metadata.mime_type)}`,
    { type: metadata.mime_type }
  );
  if (!bytes.byteLength || bytes.byteLength > maxCaseDocumentBytes || !(await hasValidCaseDocumentSignature(file))) {
    throw new Error("Recruitment document signature is invalid");
  }

  const documentKind = options.documentKind ?? await recognizeRecruitmentImage(bytes, metadata.mime_type);
  let requirementId = options.requirementId ?? null;
  if (!requirementId && documentKind) {
    const requirementResponse = await fetch(
      `${options.supabaseUrl}/rest/v1/recruitment_document_requirements` +
        `?company_id=eq.${encodeURIComponent(options.companyId)}` +
        `&application_id=eq.${encodeURIComponent(options.applicationId)}` +
        `&document_kind=eq.${encodeURIComponent(documentKind)}` +
        `&status=eq.pending&select=id&limit=1`,
      { headers: options.headers }
    );
    if (requirementResponse.ok) {
      const requirements = await requirementResponse.json() as Array<{ id: string }>;
      requirementId = requirements[0]?.id ?? null;
    }
  }

  const storagePath = `${options.companyId}/${options.applicationId}/${crypto.randomUUID()}.${caseDocumentExtension(metadata.mime_type)}`;
  const objectUrl = `${options.supabaseUrl}/storage/v1/object/recruitment-documents/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
  const upload = await fetch(objectUrl, {
    method: "POST",
    headers: { ...options.headers, "Content-Type": metadata.mime_type, "x-upsert": "false" },
    body: bytes,
  });
  if (!upload.ok) throw new Error(`Recruitment document upload failed: ${upload.status}`);

  const documentResponse = await fetch(`${options.supabaseUrl}/rest/v1/recruitment_candidate_documents`, {
    method: "POST",
    headers: { ...options.headers, Prefer: "return=minimal" },
    body: JSON.stringify({
      company_id: options.companyId,
      application_id: options.applicationId,
      candidate_id: options.candidateId,
      requirement_id: requirementId,
      document_kind: documentKind,
      classification_status: requirementId ? "classified" : "unclassified",
      file_name: cleanCaseDocumentName(file.name),
      storage_path: storagePath,
      mime_type: metadata.mime_type,
      size_bytes: bytes.byteLength,
      source: "whatsapp",
      whatsapp_message_id: options.whatsappMessageId,
    }),
  });
  if (!documentResponse.ok) {
    await fetch(objectUrl, { method: "DELETE", headers: options.headers });
    throw new Error(`Recruitment document metadata failed: ${documentResponse.status}`);
  }

  if (!requirementId) return true;

  const requirementResponse = await fetch(
    `${options.supabaseUrl}/rest/v1/recruitment_document_requirements` +
      `?id=eq.${encodeURIComponent(requirementId)}` +
      `&company_id=eq.${encodeURIComponent(options.companyId)}`,
    {
      method: "PATCH",
      headers: { ...options.headers, Prefer: "return=minimal" },
      body: JSON.stringify({
        status: "received",
        received_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!requirementResponse.ok) throw new Error(`Recruitment requirement receipt failed: ${requirementResponse.status}`);
  return true;
}
