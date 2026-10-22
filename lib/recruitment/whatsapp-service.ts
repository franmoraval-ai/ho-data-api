import { extractCandidateContextFromConversation } from "@/lib/recruitment/candidate-name";
import { classifyRecruitmentDocument } from "@/lib/recruitment/document-classification";
import {
  getRecruitmentWhatsAppTransition,
  type RecruitmentWhatsAppJob,
  type RecruitmentWhatsAppSession,
} from "@/lib/recruitment/whatsapp-intake";
import { storeRecruitmentWhatsAppDocument } from "@/lib/recruitment/whatsapp-documents";

type IntakeArgs = {
  companyId: string;
  contactId: string;
  conversationId: string;
  incomingText: string;
  phone: string;
  accessToken: string | null;
  apiVersion: string;
  media?: { id: string; fileName?: string } | null;
  whatsappMessageId: string;
  headers: Record<string, string>;
  supabaseUrl: string;
  welcomeMessage?: string | null;
};

function findStoredWhatsAppMessage(value: unknown, messageId: string): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  if (!Array.isArray(value) && (value as Record<string, unknown>).id === messageId) return value as Record<string, unknown>;
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    const found = findStoredWhatsAppMessage(child, messageId);
    if (found) return found;
  }
  return null;
}

function storedMediaId(message: { whatsapp_message_id: string | null; message_type: string | null; media_id: string | null; raw_payload: unknown }) {
  if (message.media_id) return message.media_id;
  if (!message.whatsapp_message_id || !message.message_type) return null;
  const payload = findStoredWhatsAppMessage(message.raw_payload, message.whatsapp_message_id);
  const media = payload?.[message.message_type];
  return media && typeof media === "object" && !Array.isArray(media) && typeof (media as Record<string, unknown>).id === "string"
    ? (media as Record<string, unknown>).id as string
    : null;
}

export async function handleRecruitmentWhatsAppIntake(args: IntakeArgs) {
  const moduleResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/dashboard_modules?slug=eq.reclutamiento&active=eq.true&select=id&limit=1`,
    { headers: args.headers }
  );
  if (!moduleResponse.ok) throw new Error("Recruitment module lookup failed");
  const modules = await moduleResponse.json() as Array<{ id: string }>;
  if (!modules[0]) return { handled: false, replyText: "" };

  const assignmentResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/company_dashboard_modules` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&dashboard_module_id=eq.${encodeURIComponent(modules[0].id)}` +
      `&enabled=eq.true&select=company_id&limit=1`,
    { headers: args.headers }
  );
  if (!assignmentResponse.ok) throw new Error("Recruitment assignment lookup failed");
  const assignments = await assignmentResponse.json() as Array<{ company_id: string }>;
  if (!assignments[0]) return { handled: false, replyText: "" };

  const jobsResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_job_openings` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&status=eq.published&or=(closes_at.is.null,closes_at.gte.${encodeURIComponent(new Date().toISOString())})` +
      `&select=id,title,department,location,employment_type,openings_count,description,requirements,closes_at&order=created_at.asc`,
    { headers: args.headers }
  );
  if (!jobsResponse.ok) throw new Error("Recruitment jobs lookup failed");
  const jobs = await jobsResponse.json() as RecruitmentWhatsAppJob[];

  const sessionResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_whatsapp_sessions` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&conversation_id=eq.${encodeURIComponent(args.conversationId)}` +
      `&select=step,selected_job_id,application_id,data&limit=1`,
    { headers: args.headers }
  );
  if (!sessionResponse.ok) throw new Error("Recruitment session lookup failed");
  const sessions = await sessionResponse.json() as RecruitmentWhatsAppSession[];
  let session: RecruitmentWhatsAppSession | null = sessions[0] ?? null;
  const normalizedIncoming = args.incomingText.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (session?.application_id && ["complete", "menu"].includes(session.step)) {
    if (normalizedIncoming === "2" || /\b(estado|estatus|como va|seguimiento|consultar(?: mi| la)? postulacion|mi postulacion)\b/.test(normalizedIncoming)) {
      return { handled: true, replyText: await getApplicationStatusNotice(args, session.application_id) };
    }
  }
  if (session?.step === "complete" && session.application_id) {
    const rejectedNotice = await getRejectedApplicationNotice(args, session.application_id);
    if (rejectedNotice) {
      const requestsAnotherVacancy = /\b(nueva|nuevas|otra|otras)\s+(vacante|vacantes|oportunidad|oportunidades)\b|\b(volver a postular|quiero postular|quiero trabajar)\b/.test(normalizedIncoming);
      if (requestsAnotherVacancy) {
        session = null;
      } else {
        return { handled: true, replyText: rejectedNotice };
      }
    }
  }
  if (
    session?.selected_job_id &&
    session.step !== "complete" &&
    !jobs.some((job) => job.id === session?.selected_job_id)
  ) {
    session = null;
  }

  if (session?.step === "complete" && session.application_id) {
    const continuesDocuments = Boolean(args.media) || /\b(documento|documentos|archivo|archivos|requisito|requisitos|expediente)\b/.test(normalizedIncoming);
    if (continuesDocuments) {
      const documentReply = await handleCandidateDocuments(args, session.application_id);
      if (documentReply) return { handled: true, replyText: documentReply };
    }
  }

  let initialData: Record<string, string | null> = {};
  if (!session || !session.data.first_name || !session.data.experience_summary) {
    const historyResponse = await fetch(
      `${args.supabaseUrl}/rest/v1/messages?company_id=eq.${encodeURIComponent(args.companyId)}` +
        `&conversation_id=eq.${encodeURIComponent(args.conversationId)}` +
        "&select=direction,message_text&order=created_at.asc&limit=80",
      { headers: args.headers }
    );
    if (historyResponse.ok) {
      const turns = await historyResponse.json() as Array<{
        direction: string | null;
        message_text: string | null;
      }>;
      initialData = extractCandidateContextFromConversation(turns);
      if (session) {
        const storedName = (session.data.first_name ?? "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        const storedNameIsAnswer = /\b(portacion|salario|sueldo|horario|requisito|licencia)\b/.test(storedName);
        session = {
          ...session,
          data: storedNameIsAnswer
            ? { ...session.data, ...initialData }
            : { ...initialData, ...session.data },
        };
      }
    }
  }

  const transition = getRecruitmentWhatsAppTransition({
    jobs,
    message: args.incomingText,
    session,
    welcomeMessage: args.welcomeMessage,
    hasMedia: Boolean(args.media),
    initialData,
  });

  if (!transition.handled) return { handled: false, replyText: "" };

  let applicationId: string | null = session?.application_id ?? null;
  if (transition.complete) {
    if (!transition.selectedJobId || !transition.data.first_name) {
      throw new Error("Recruitment intake is incomplete");
    }
    const applicationResponse = await fetch(
      `${args.supabaseUrl}/rest/v1/rpc/create_recruitment_whatsapp_application_v2`,
      {
        method: "POST",
        headers: args.headers,
        body: JSON.stringify({
          target_company_id: args.companyId,
          target_contact_id: args.contactId,
          target_conversation_id: args.conversationId,
          target_job_id: transition.selectedJobId,
          target_first_name: transition.data.first_name,
          target_last_name: transition.data.last_name,
          target_identification: transition.data.identification,
          target_phone: args.phone,
          target_email: transition.data.email,
          target_province: transition.data.province,
          target_canton: transition.data.canton,
          target_district: transition.data.district,
          target_preferred_schedule: null,
          target_transportation: transition.data.transportation,
          target_driver_license: transition.data.driver_license,
          target_weekend_availability: null,
          target_experience_summary: transition.data.experience_summary,
          target_availability: transition.data.availability,
        }),
      }
    );
    if (!applicationResponse.ok) {
      throw new Error(`Recruitment application creation failed: ${await applicationResponse.text()}`);
    }
    applicationId = await applicationResponse.json() as string;
    if (transition.data.requirement_observations) {
      const observationText = `Observaciones declaradas por WhatsApp: ${transition.data.requirement_observations}`;
      const currentNotesResponse = await fetch(
        `${args.supabaseUrl}/rest/v1/recruitment_job_applications` +
          `?id=eq.${encodeURIComponent(applicationId)}` +
          `&company_id=eq.${encodeURIComponent(args.companyId)}` +
          `&select=notes&limit=1`,
        { headers: args.headers }
      );
      if (!currentNotesResponse.ok) throw new Error("Recruitment application notes lookup failed");
      const currentNotesRows = await currentNotesResponse.json() as Array<{ notes: string | null }>;
      const currentNotes = currentNotesRows[0]?.notes?.trim() ?? "";
      const notes = currentNotes.includes(observationText)
        ? currentNotes
        : [currentNotes, observationText].filter(Boolean).join("\n");
      const notesResponse = await fetch(
        `${args.supabaseUrl}/rest/v1/recruitment_job_applications` +
          `?id=eq.${encodeURIComponent(applicationId)}` +
          `&company_id=eq.${encodeURIComponent(args.companyId)}`,
        {
          method: "PATCH",
          headers: { ...args.headers, Prefer: "return=minimal" },
          body: JSON.stringify({
            notes,
            updated_at: new Date().toISOString(),
          }),
        }
      );
      if (!notesResponse.ok) throw new Error("Recruitment requirement observations save failed");
    }
    await importEarlierConversationDocuments(args, applicationId);
  }

  const saveSessionResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_whatsapp_sessions?on_conflict=company_id,conversation_id`,
    {
      method: "POST",
      headers: { ...args.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        company_id: args.companyId,
        conversation_id: args.conversationId,
        contact_id: args.contactId,
        selected_job_id: transition.selectedJobId,
        application_id: applicationId,
        step: transition.step,
        data: transition.data,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!saveSessionResponse.ok) throw new Error("Recruitment session save failed");

  return { handled: transition.handled, replyText: transition.replyText };
}

async function getApplicationStatusNotice(args: IntakeArgs, applicationId: string) {
  const applicationResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_job_applications?id=eq.${encodeURIComponent(applicationId)}` +
      `&company_id=eq.${encodeURIComponent(args.companyId)}&select=stage_id,job_id&limit=1`,
    { headers: args.headers }
  );
  if (!applicationResponse.ok) throw new Error("Recruitment status lookup failed");
  const application = (await applicationResponse.json() as Array<{ stage_id: string; job_id: string }>)[0];
  if (!application) return "No encontré una postulación activa asociada a esta conversación.";
  const [stageResponse, jobResponse, interviewResponse] = await Promise.all([
    fetch(`${args.supabaseUrl}/rest/v1/recruitment_stage_definitions?id=eq.${application.stage_id}&company_id=eq.${args.companyId}&select=name,category&limit=1`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/recruitment_job_openings?id=eq.${application.job_id}&company_id=eq.${args.companyId}&select=title&limit=1`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/recruitment_interviews?application_id=eq.${applicationId}&company_id=eq.${args.companyId}&status=eq.scheduled&scheduled_at=gte.${encodeURIComponent(new Date().toISOString())}&select=scheduled_at,location&order=scheduled_at.asc&limit=1`, { headers: args.headers }),
  ]);
  if (!stageResponse.ok || !jobResponse.ok || !interviewResponse.ok) throw new Error("Recruitment status details lookup failed");
  const stage = (await stageResponse.json() as Array<{ name: string; category: string }>)[0];
  const job = (await jobResponse.json() as Array<{ title: string }>)[0];
  const interview = (await interviewResponse.json() as Array<{ scheduled_at: string; location: string | null }>)[0];
  const details = [`*Vacante:* ${job?.title ?? "Proceso de selección"}`, `*Estado actual:* ${stage?.name ?? "En revisión"}`];
  if (interview) {
    const date = new Intl.DateTimeFormat("es-CR", { dateStyle: "full", timeStyle: "short", timeZone: "America/Costa_Rica" }).format(new Date(interview.scheduled_at));
    details.push(`*Próxima entrevista:* ${date}${interview.location ? ` · ${interview.location}` : ""}`);
  }
  details.push(stage?.category === "rejected" ? "Podés escribir *nuevas vacantes* para consultar otras oportunidades." : "RR.HH. te contactará por este medio cuando exista una actualización.");
  return `Este es el estado de tu postulación:\n\n${details.join("\n")}`;
}

async function getRejectedApplicationNotice(args: IntakeArgs, applicationId: string) {
  const applicationResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_job_applications` +
      `?id=eq.${encodeURIComponent(applicationId)}` +
      `&company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&select=stage_id,job_id&limit=1`,
    { headers: args.headers }
  );
  if (!applicationResponse.ok) throw new Error("Recruitment application status lookup failed");
  const applications = await applicationResponse.json() as Array<{ stage_id: string; job_id: string }>;
  const application = applications[0];
  if (!application) return null;

  const [stageResponse, jobResponse] = await Promise.all([
    fetch(
      `${args.supabaseUrl}/rest/v1/recruitment_stage_definitions` +
        `?id=eq.${encodeURIComponent(application.stage_id)}` +
        `&company_id=eq.${encodeURIComponent(args.companyId)}` +
        `&select=category&limit=1`,
      { headers: args.headers }
    ),
    fetch(
      `${args.supabaseUrl}/rest/v1/recruitment_job_openings` +
        `?id=eq.${encodeURIComponent(application.job_id)}` +
        `&company_id=eq.${encodeURIComponent(args.companyId)}` +
        `&select=title&limit=1`,
      { headers: args.headers }
    ),
  ]);
  if (!stageResponse.ok || !jobResponse.ok) throw new Error("Recruitment rejection status lookup failed");
  const stages = await stageResponse.json() as Array<{ category: string }>;
  if (stages[0]?.category !== "rejected") return null;
  const jobs = await jobResponse.json() as Array<{ title: string }>;
  const jobLabel = jobs[0]?.title ? ` para *${jobs[0].title}*` : "";
  return `Gracias por escribirnos. Te informamos que tu postulación${jobLabel} fue cerrada y no continúa en el proceso de selección.\n\nAgradecemos mucho tu interés. Si querés conocer otras oportunidades, respondé *nuevas vacantes*.`;
}

async function handleCandidateDocuments(args: IntakeArgs, applicationId: string) {
  const requirementsResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_document_requirements` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&application_id=eq.${encodeURIComponent(applicationId)}` +
      `&select=id,label,status,position&order=position.asc`,
    { headers: args.headers }
  );
  if (!requirementsResponse.ok) throw new Error("Recruitment requirements lookup failed");
  const requirements = await requirementsResponse.json() as Array<{
    id: string; label: string; status: string; position: number;
  }>;
  const pending = requirements.find((requirement) => requirement.status === "pending");
  const existingFilesResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_candidate_documents` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&application_id=eq.${encodeURIComponent(applicationId)}&select=id&limit=1`,
    { headers: args.headers }
  );
  if (!existingFilesResponse.ok) throw new Error("Recruitment existing documents lookup failed");
  const hasFilesAwaitingReview = ((await existingFilesResponse.json()) as unknown[]).length > 0;
  if (!args.media) {
    if (hasFilesAwaitingReview && pending) {
      return "Ya recibimos archivos para su expediente. RR.HH. los revisará antes de solicitar información o documentos adicionales.";
    }
    return pending
      ? `Para continuar con su expediente, envíe ahora: *${pending.label}*. Puede ser una foto clara o un archivo PDF.`
      : requirements.length
        ? "¡Gracias! Su expediente documental está completo y listo para revisión de RR.HH."
        : null;
  }
  const existingDocumentResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_candidate_documents` +
      `?whatsapp_message_id=eq.${encodeURIComponent(args.whatsappMessageId)}` +
      `&select=id&limit=1`,
    { headers: args.headers }
  );
  if (!existingDocumentResponse.ok) throw new Error("Recruitment document retry lookup failed");
  if (((await existingDocumentResponse.json()) as unknown[]).length) {
    return pending
      ? `Documento recibido. Ahora envíe: *${pending.label}*.`
      : "Este archivo ya estaba agregado a su expediente.";
  }
  if (!args.accessToken) throw new Error("Recruitment document token missing");

  const applicationResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_job_applications` +
      `?id=eq.${encodeURIComponent(applicationId)}` +
      `&company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&select=candidate_id&limit=1`,
    { headers: args.headers }
  );
  if (!applicationResponse.ok) throw new Error("Recruitment application lookup failed");
  const applications = await applicationResponse.json() as Array<{ candidate_id: string }>;
  if (!applications[0]) throw new Error("Recruitment application missing");

  await storeRecruitmentWhatsAppDocument({
    accessToken: args.accessToken,
    apiVersion: args.apiVersion,
    applicationId,
    candidateId: applications[0].candidate_id,
    companyId: args.companyId,
    fileName: args.media.fileName,
    headers: args.headers,
    mediaId: args.media.id,
    documentKind: classifyRecruitmentDocument(
      [args.media.fileName, args.incomingText].filter(Boolean).join(" ")
    ) ?? undefined,
      requirementId: null,
    supabaseUrl: args.supabaseUrl,
    whatsappMessageId: args.whatsappMessageId,
  });

  return "Archivo recibido y agregado a su expediente. RR.HH. revisará la documentación antes de solicitar algo adicional.";
}

async function importEarlierConversationDocuments(args: IntakeArgs, applicationId: string) {
  if (!args.accessToken) return;
  const [applicationResponse, messagesResponse] = await Promise.all([
    fetch(
      `${args.supabaseUrl}/rest/v1/recruitment_job_applications` +
        `?id=eq.${encodeURIComponent(applicationId)}` +
        `&company_id=eq.${encodeURIComponent(args.companyId)}&select=candidate_id&limit=1`,
      { headers: args.headers }
    ),
    fetch(
      `${args.supabaseUrl}/rest/v1/messages` +
        `?company_id=eq.${encodeURIComponent(args.companyId)}` +
        `&conversation_id=eq.${encodeURIComponent(args.conversationId)}` +
        `&direction=eq.inbound&message_type=in.(image,document)` +
        `&select=whatsapp_message_id,message_type,media_id,media_filename,message_text,raw_payload&order=created_at.asc`,
      { headers: args.headers }
    ),
  ]);
  if (!applicationResponse.ok || !messagesResponse.ok) {
    throw new Error("Earlier recruitment documents lookup failed");
  }
  const applications = await applicationResponse.json() as Array<{ candidate_id: string }>;
  const messages = await messagesResponse.json() as Array<{
    whatsapp_message_id: string | null;
    message_type: string | null;
    media_id: string | null;
    media_filename: string | null;
    message_text: string | null;
    raw_payload: unknown;
  }>;
  if (!applications[0]) return;

  for (const message of messages) {
    const mediaId = storedMediaId(message);
    if (!message.whatsapp_message_id || !mediaId) continue;
    try {
      await storeRecruitmentWhatsAppDocument({
        accessToken: args.accessToken,
        apiVersion: args.apiVersion,
        applicationId,
        candidateId: applications[0].candidate_id,
        companyId: args.companyId,
        documentKind: classifyRecruitmentDocument(
          [message.media_filename, message.message_text].filter(Boolean).join(" ")
        ),
        fileName: message.media_filename ?? undefined,
        headers: args.headers,
        mediaId,
        requirementId: null,
        supabaseUrl: args.supabaseUrl,
        whatsappMessageId: message.whatsapp_message_id,
      });
    } catch (error) {
      console.warn("Earlier recruitment document could not be imported", {
        applicationId,
        messageId: message.whatsapp_message_id,
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  }
}
