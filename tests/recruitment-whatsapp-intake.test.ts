import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  extractCandidateContextFromConversation,
  extractCandidateNameFromMessages,
} from "../lib/recruitment/candidate-name.ts";
import { classifyRecruitmentDocument } from "../lib/recruitment/document-classification.ts";
import {
  getRecruitmentWhatsAppTransition,
  type RecruitmentWhatsAppSession,
} from "../lib/recruitment/whatsapp-intake.ts";

const jobs = [
  {
    id: "job-1",
    title: "Oficial de seguridad",
    department: "Operaciones",
    location: "San José",
    employment_type: "full_time",
    openings_count: 2,
    description: "Control de acceso y rondas preventivas.",
    requirements: "Carnet de portación al día.\nCartas de servicio.",
    closes_at: "2026-10-31T05:59:59.999Z",
  },
  { id: "job-2", title: "Asistente administrativo", department: "Administración", location: "Heredia" },
];

test("candidate names stated in conversation override the WhatsApp alias", () => {
  assert.deepEqual(
    extractCandidateNameFromMessages([
      "Buenas",
      "Estoy interesado en la vacante",
      "Mi nombre es Joel Antonio Vargas Mora",
    ]),
    { firstName: "Joel Antonio", lastName: "Vargas Mora" }
  );
  assert.deepEqual(
    extractCandidateNameFromMessages(["Diego Núñez Martínez CED 701490645"]),
    { firstName: "Diego", lastName: "Núñez Martínez" }
  );
});

test("recruitment WhatsApp intake starts only when the message has employment intent", () => {
  const unrelated = getRecruitmentWhatsAppTransition({ jobs, message: "Hola, necesito una cotización", session: null });
  assert.equal(unrelated.handled, false);
  assert.equal(unrelated.replyText, "");

  const vacancies = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Quiero ver vacantes",
    session: null,
  });
  assert.match(vacancies.replyText, /1\. Oficial de seguridad/);
  assert.match(vacancies.replyText, /2\. Asistente administrativo/);
  assert.equal(vacancies.handled, true);
  assert.equal(vacancies.step, "job_selection");

  const localPhrase = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Busco brete",
    session: null,
  });
  assert.equal(localPhrase.handled, true);
  assert.equal(localPhrase.step, "job_selection");

  const selected = getRecruitmentWhatsAppTransition({
    jobs,
    message: "1",
    session: asSession(vacancies),
  });
  assert.equal(selected.selectedJobId, "job-1");
  assert.equal(selected.step, "first_name");
});

test("recruitment menu uses the configured welcome and routes general inquiries", () => {
  const welcome = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Menú principal",
    session: { step: "job_selection", selected_job_id: null, data: {} },
    welcomeMessage: "Bienvenido a Seguridad Los Halcones.",
  });
  assert.match(welcome.replyText, /Bienvenido a Seguridad Los Halcones/);
  assert.match(welcome.replyText, /1\. Ver vacantes disponibles/);
  assert.match(welcome.replyText, /2\. Hacer otra consulta/);

  const general = getRecruitmentWhatsAppTransition({
    jobs,
    message: "2",
    session: asSession(welcome),
  });
  assert.equal(general.step, "menu");
  assert.equal(general.handled, true);
  assert.match(general.replyText, /podemos ayudarte/);

  const continued = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Necesito información de sus servicios",
    session: asSession(general),
  });
  assert.equal(continued.step, "menu");
  assert.equal(continued.handled, false);
});

test("without published vacancies the general assistant handles the conversation", () => {
  const transition = getRecruitmentWhatsAppTransition({
    jobs: [],
    message: "Hola",
    session: null,
  });
  assert.equal(transition.step, "menu");
  assert.equal(transition.handled, false);
  assert.equal(transition.replyText, "");
});

test("candidates can return to the main menu from vacancy selection", () => {
  const reset = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Menú principal",
    session: { step: "job_selection", selected_job_id: null, data: {} },
  });

  assert.equal(reset.step, "menu");
  assert.match(reset.replyText, /1\. Ver vacantes disponibles/);
  assert.match(reset.replyText, /2\. Hacer otra consulta/);

  const vacancies = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Opción 1",
    session: { step: "menu", selected_job_id: null, data: {} },
  });
  assert.equal(vacancies.step, "job_selection");
  assert.match(vacancies.replyText, /menú principal/);

  const general = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Opción 2",
    session: { step: "menu", selected_job_id: null, data: {} },
  });
  assert.equal(general.handled, true);
  assert.match(general.replyText, /podemos ayudarte/);
});

test("recruitment messages stay warm, progressive, and action-oriented", () => {
  const selected = getRecruitmentWhatsAppTransition({
    jobs,
    message: "1",
    session: { step: "job_selection", selected_job_id: null, data: {} },
  });
  assert.match(selected.replyText, /¡Excelente elección!/);
  assert.match(selected.replyText, /Vamos paso a paso/);

  const next = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Ana",
    session: asSession(selected),
  });
  assert.match(next.replyText, /¡Mucho gusto, Ana!/);
  assert.match(next.replyText, /apellidos/);
});

test("recruitment WhatsApp intake captures a complete application one answer at a time", () => {
  let current = getRecruitmentWhatsAppTransition({
    jobs,
    message: "2",
    session: { step: "job_selection", selected_job_id: null, data: {} },
  });
  assert.equal(current.selectedJobId, "job-2");

  for (const answer of [
    "Ana",
    "Mora Solano",
    "1-1111-1111",
    "ana@example.com",
    "Heredia",
    "Heredia",
    "Mercedes",
    "Transporte propio",
    "B1",
    "Tres años en administración",
    "Inmediata",
  ]) {
    current = getRecruitmentWhatsAppTransition({ jobs, message: answer, session: asSession(current) });
  }

  assert.equal(current.complete, false);
  assert.equal(current.step, "confirmation");
  assert.equal(current.data.first_name, "Ana");
  assert.equal(current.data.availability, "Inmediata");
  assert.match(current.replyText, /Revisá tus datos/);
  assert.match(current.replyText, /Ana Mora Solano/);

  current = getRecruitmentWhatsAppTransition({
    jobs,
    message: "confirmar",
    session: asSession(current),
  });

  assert.equal(current.complete, true);
  assert.equal(current.step, "complete");
  assert.match(current.replyText, /postulación quedó registrada/);
});

test("recruitment flow can be cancelled and releases later general questions", () => {
  const cancelled = getRecruitmentWhatsAppTransition({
    jobs,
    message: "cancelar",
    session: { step: "email", selected_job_id: "job-1", data: { first_name: "Luis" } },
  });
  assert.equal(cancelled.step, "menu");
  assert.equal(cancelled.handled, true);
  assert.match(cancelled.replyText, /cancelado/);

  const released = getRecruitmentWhatsAppTransition({
    jobs,
    message: "¿Qué servicios ofrecen?",
    session: { step: "complete", selected_job_id: "job-1", data: {} },
  });
  assert.equal(released.handled, false);
});

test("recruitment WhatsApp intake can restart and rejects invalid email", () => {
  const invalidEmail = getRecruitmentWhatsAppTransition({
    jobs,
    message: "correo-invalido",
    session: { step: "email", selected_job_id: "job-1", data: { first_name: "Luis" } },
  });
  assert.equal(invalidEmail.step, "email");
  assert.match(invalidEmail.replyText, /correo está incompleto/);

  const restarted = getRecruitmentWhatsAppTransition({
    jobs,
    message: "menú",
    session: asSession(invalidEmail),
  });
  assert.equal(restarted.step, "menu");
  assert.deepEqual(restarted.data, {});
});

test("recruitment reuses name, location and experience from the earlier conversation", () => {
  const context = extractCandidateContextFromConversation([
    { direction: "outbound", message_text: "Para empezar, ¿me compartís tu nombre completo?" },
    { direction: "inbound", message_text: "Elias Alberto Retana Hernandez" },
    { direction: "outbound", message_text: "¿En qué provincia, cantón o distrito vivís?" },
    { direction: "inbound", message_text: "Escazu" },
    { direction: "outbound", message_text: "¿Ya tenés experiencia como oficial de seguridad?" },
    { direction: "inbound", message_text: "He trabajado en condominios y centros comerciales" },
  ]);
  assert.deepEqual(context, {
    first_name: "Elias Alberto",
    last_name: "Retana Hernandez",
    district: "Escazu",
    experience_summary: "He trabajado en condominios y centros comerciales",
  });

  const selected = getRecruitmentWhatsAppTransition({
    jobs,
    message: "1",
    session: { step: "job_selection", selected_job_id: null, data: context },
  });
  assert.equal(selected.step, "identification");
  assert.match(selected.replyText, /Elias Alberto Retana Hernandez/);

  const requirementAnswer = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Portación no tengo",
    session: asSession(selected),
  });
  assert.equal(requirementAnswer.step, "identification");
  assert.equal(requirementAnswer.data.first_name, "Elias Alberto");
  assert.equal(requirementAnswer.data.identification, undefined);
  assert.equal(requirementAnswer.data.requirement_observations, "No cuenta con portación vigente");
  assert.match(requirementAnswer.replyText, /requisito/);
  assert.match(requirementAnswer.replyText, /identificación/);
});

test("requirement disclosures are retained without consuming the pending field", () => {
  const first = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Portación no tengo",
    session: { step: "first_name", selected_job_id: "job-1", data: {} },
  });
  assert.equal(first.step, "first_name");
  assert.equal(first.data.first_name, undefined);
  assert.equal(first.data.requirement_observations, "No cuenta con portación vigente");

  const repeated = getRecruitmentWhatsAppTransition({
    jobs,
    message: "No cuento con portación",
    session: asSession(first),
  });
  assert.equal(repeated.data.requirement_observations, "No cuenta con portación vigente");
  assert.match(repeated.replyText, /nombre completo/);
});

test("media sent before selecting a vacancy is acknowledged and preserves the intake step", () => {
  const firstImage = getRecruitmentWhatsAppTransition({
    jobs,
    message: "",
    session: null,
    hasMedia: true,
  });
  assert.equal(firstImage.handled, true);
  assert.equal(firstImage.step, "menu");
  assert.match(firstImage.replyText, /archivo/);
  assert.match(firstImage.replyText, /otra consulta/);

  const choseRecruitment = getRecruitmentWhatsAppTransition({
    jobs,
    message: "1",
    session: asSession(firstImage),
  });
  assert.equal(choseRecruitment.step, "job_selection");

  const secondImage = getRecruitmentWhatsAppTransition({
    jobs,
    message: "",
    session: asSession(choseRecruitment),
    hasMedia: true,
  });
  assert.equal(secondImage.step, "job_selection");
  assert.match(secondImage.replyText, /También recibí este archivo/);

  const imageDuringName = getRecruitmentWhatsAppTransition({
    jobs,
    message: "",
    session: { step: "first_name", selected_job_id: "job-1", data: {} },
    hasMedia: true,
  });
  assert.equal(imageDuringName.step, "first_name");
  assert.equal(imageDuringName.data.first_name, undefined);
  assert.match(imageDuringName.replyText, /nombre completo/);
});

test("recruitment intake preserves context when candidates send rich or out-of-order answers", () => {
  const both = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Ambas",
    session: { step: "job_selection", selected_job_id: null, data: {} },
  });
  assert.equal(both.step, "job_selection");
  assert.match(both.replyText, /una vacante a la vez/);

  const namedJob = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Oficial de seguridad en San José",
    session: asSession(both),
  });
  assert.equal(namedJob.selectedJobId, "job-1");
  assert.equal(namedJob.step, "first_name");

  const fullName = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Grace Mabelly Anchía Solís\nVivo en Tres Ríos",
    session: asSession(namedJob),
  });
  assert.equal(fullName.step, "identification");
  assert.equal(fullName.data.first_name, "Grace Mabelly");
  assert.equal(fullName.data.last_name, "Anchía Solís");
  assert.equal(fullName.data.district, "Tres Ríos");

  const invalidId = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Grace Anchía Solís",
    session: asSession(fullName),
  });
  assert.equal(invalidId.step, "identification");
  assert.equal(invalidId.data.identification, undefined);
  assert.match(invalidId.replyText, /número de identificación/);
});

test("vacancy questions are answered without consuming the pending candidate field", () => {
  const salary = getRecruitmentWhatsAppTransition({
    jobs,
    message: "¿Cuál sería el salario?",
    session: { step: "first_name", selected_job_id: "job-1", data: {} },
  });

  assert.equal(salary.step, "first_name");
  assert.equal(salary.data.first_name, undefined);
  assert.match(salary.replyText, /salario no está indicado/);
  assert.match(salary.replyText, /nombre completo/);

  const location = getRecruitmentWhatsAppTransition({
    jobs,
    message: "¿Dónde queda el puesto?",
    session: { step: "identification", selected_job_id: "job-1", data: { first_name: "Diego", last_name: "Núñez Martínez" } },
  });
  assert.equal(location.step, "identification");
  assert.match(location.replyText, /San José/);
  assert.match(location.replyText, /número de identificación/);
});

test("a full name and identification in one reply skip repeated questions", () => {
  const result = getRecruitmentWhatsAppTransition({
    jobs,
    message: "Diego Núñez Martínez CED 701490645",
    session: { step: "first_name", selected_job_id: "job-1", data: {} },
  });

  assert.equal(result.step, "email");
  assert.equal(result.data.first_name, "Diego");
  assert.equal(result.data.last_name, "Núñez Martínez");
  assert.equal(result.data.identification, "701490645");
  assert.match(result.replyText, /guardé tu nombre completo y tu identificación/);
  assert.match(result.replyText, /correo electrónico/);
});

test("identification labels and prior answers do not stall or repeat the intake", () => {
  const identification = getRecruitmentWhatsAppTransition({
    jobs,
    message: "111550539 cédula",
    session: { step: "identification", selected_job_id: "job-1", data: { first_name: "Jonathan", last_name: "López Zúñiga" } },
  });
  assert.equal(identification.step, "email");
  assert.equal(identification.data.identification, "111550539");

  const email = getRecruitmentWhatsAppTransition({
    jobs,
    message: "jonathan@example.com",
    session: {
      step: "email",
      selected_job_id: "job-1",
      data: { ...identification.data, province: "San José", canton: "Alajuelita", district: "San Felipe" },
    },
  });
  assert.equal(email.step, "transportation");

  const license = getRecruitmentWhatsAppTransition({
    jobs,
    message: "no",
    session: {
      step: "driver_license",
      selected_job_id: "job-1",
      data: { ...email.data, experience_summary: "Experiencia en centros comerciales" },
    },
  });
  assert.equal(license.step, "availability");
});

test("candidate context extracts province and canton from a multiline zone answer", () => {
  const context = extractCandidateContextFromConversation([
    { direction: "outbound", message_text: "¿En qué zona vivís (provincia y cantón)?" },
    { direction: "inbound", message_text: "Sanjose.   ......\n alajuelita" },
  ]);
  assert.equal(context.province, "Sanjose");
  assert.equal(context.canton, "alajuelita");
});

test("a vacancy response during personal data capture changes the job instead of becoming a name", () => {
  const changed = getRecruitmentWhatsAppTransition({
    jobs,
    message: "2. Asistente administrativo - Heredia",
    session: { step: "first_name", selected_job_id: "job-1", data: {} },
  });
  assert.equal(changed.selectedJobId, "job-2");
  assert.equal(changed.step, "first_name");
  assert.equal(changed.data.first_name, undefined);
  assert.match(changed.replyText, /cambié la postulación/);
});

function asSession(transition: ReturnType<typeof getRecruitmentWhatsAppTransition>): RecruitmentWhatsAppSession {
  return {
    step: transition.step,
    selected_job_id: transition.selectedJobId,
    data: transition.data,
  };
}
  test("selected WhatsApp vacancy includes its complete job information", () => {
    const selected = getRecruitmentWhatsAppTransition({
      jobs,
      message: "1",
      session: { step: "job_selection", selected_job_id: null, data: {} },
    });

    assert.match(selected.replyText, /Oficial de seguridad/);
    assert.match(selected.replyText, /Departamento:\* Operaciones/);
    assert.match(selected.replyText, /Ubicación:\* San José/);
    assert.match(selected.replyText, /Jornada:\* Tiempo completo/);
    assert.match(selected.replyText, /Plazas disponibles:\* 2/);
    assert.match(selected.replyText, /Descripción del puesto:[\s\S]*Control de acceso/);
    assert.match(selected.replyText, /Requisitos:[\s\S]*Carnet de portación/);
    assert.match(selected.replyText, /Fecha límite/);
    assert.match(selected.replyText, /¿cuál es tu nombre completo\?/);
  });
test("recruitment WhatsApp persistence is tenant scoped and service-only", async () => {
  const [migration, completionFix] = await Promise.all([
    readFile("supabase/migrations/202610050008_recruitment_whatsapp_intake.sql", "utf8"),
    readFile("supabase/migrations/202610050010_fix_recruitment_whatsapp_completion.sql", "utf8"),
  ]);

  assert.match(migration, /unique \(company_id, conversation_id\)/);
  assert.match(migration, /foreign key \(selected_job_id, company_id\)/);
  assert.match(migration, /conversation\.company_id = target_company_id/);
  assert.match(migration, /job\.status = 'published'/);
  assert.match(migration, /create_recruitment_whatsapp_application/);
  assert.match(migration, /grant execute[\s\S]*to service_role/);
  assert.doesNotMatch(migration, /grant execute[\s\S]*to authenticated/);
  assert.match(completionFix, /v_candidate_id uuid/);
  assert.match(completionFix, /application\.candidate_id = v_candidate_id/);
  assert.doesNotMatch(completionFix, /application\.candidate_id = candidate_id/);
});

test("discarded applications notify candidates when they write again", async () => {
  const service = await readFile("lib/recruitment/whatsapp-service.ts", "utf8");
  assert.match(service, /getRejectedApplicationNotice/);
  assert.match(service, /category !== "rejected"/);
  assert.match(service, /fue cerrada y no continúa en el proceso de selección/);
  assert.match(service, /respondé \*nuevas vacantes\*/);
  assert.match(service, /requestsAnotherVacancy[\s\S]*session = null/);
});

test("recruitment stages enforce an ordered workflow and notify candidates", async () => {
  const [actions, notification, workspace, labelMigration, intake, service] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("lib/recruitment/stage-notification.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
    readFile("supabase/migrations/202610220004_recruitment_stage_labels.sql", "utf8"),
    readFile("lib/recruitment/whatsapp-intake.ts", "utf8"),
    readFile("lib/recruitment/whatsapp-service.ts", "utf8"),
  ]);
  assert.match(actions, /canonicalStageTransitions/);
  assert.match(actions, /Ese salto de etapa no está permitido/);
  assert.match(actions, /Indica el motivo del descarte o retiro/);
  assert.match(actions, /Indica la fecha de ingreso antes de contratar/);
  assert.match(actions, /sendRecruitmentStageNotification/);
  assert.doesNotMatch(actions, /\["profile_incomplete", "screening", "qualified"\]/);
  assert.match(notification, /qualified:/);
  assert.match(notification, /rejected:/);
  assert.match(notification, /withdrawn:/);
  assert.match(workspace, /Fecha de ingreso \(obligatoria al contratar\)/);
  assert.match(labelMigration, /Calificado/);
  assert.doesNotMatch(intake, /value === "volver"/);
  assert.match(service, /getApplicationStatusNotice/);
  assert.match(service, /\*Estado actual:\*/);
  assert.match(service, /normalizedIncoming === "2"/);
});

test("webhook routes recruitment before case and sales processing", async () => {
  const [route, service, channelMigration] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile("lib/recruitment/whatsapp-service.ts", "utf8"),
    readFile("supabase/migrations/202610050009_recruitment_whatsapp_channel.sql", "utf8"),
  ]);

  assert.match(service, /status=eq\.published/);
  assert.match(service, /employment_type,openings_count,description,requirements,closes_at/);
  assert.match(service, /create_recruitment_whatsapp_application_v2/);
  assert.match(service, /target_preferred_schedule: null/);
  assert.match(service, /target_weekend_availability: null/);
  assert.match(service, /if \(!transition\.handled\) return/);
  assert.match(service, /recruitment_candidate_documents[\s\S]*whatsapp_message_id=eq/);
  assert.match(channelMigration, /recruitment_company_id uuid/);
  assert.match(channelMigration, /phone_number_id = '1277605688775376'/);
  assert.match(channelMigration, /recruitment_company_id = '9f567fe9-4ab7-41de-826b-5ceb1c8cdc47'/);
  assert.match(route, /recruitmentCompanyId \?\? channelCompanyId/);
  assert.match(route, /const assistantId =\s*whatsappNumbers\[0\]\.assistant_id/);
  assert.match(route, /welcomeMessage: assistant\?\.welcome_message/);
  assert.match(
    route,
    /integrationToken \?\?[\s\S]*recruitmentCompanyId[\s\S]*process\.env\.WHATSAPP_ACCESS_TOKEN/
  );
  assert.match(route, /handleRecruitmentWhatsAppIntake/);
  assert.ok(
    route.indexOf("const recruitmentIntake = await handleRecruitmentWhatsAppIntake") <
      route.indexOf("const caseFile = await ensureWhatsAppCase"),
    "recruitment must be handled before case intake"
  );
  assert.match(route, /flow: "recruitment"/);
  assert.match(route, /insertedRows\.length === 0 &&[\s\S]*!context\.isRetry/);
});

test("recruitment preselection creates a progressive document checklist", async () => {
  const [migration, deliveryMigration, actions] = await Promise.all([
    readFile("supabase/migrations/202610050011_recruitment_profile_documents.sql", "utf8"),
    readFile("supabase/migrations/202610050013_recruitment_document_request_delivery.sql", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
  ]);

  assert.match(migration, /create table public\.recruitment_document_requirements/);
  assert.match(migration, /create table public\.recruitment_candidate_documents/);
  assert.match(migration, /'identity_front'.*'Cédula por delante'/);
  assert.match(migration, /'identity_back'.*'Cédula por detrás'/);
  assert.match(migration, /'criminal_record'.*'Hoja de delincuencia vigente'/);
  assert.match(migration, /'resume'.*'Currículum'/);
  assert.match(migration, /create_recruitment_whatsapp_application_v2/);
  assert.match(migration, /target_weekend_availability/);
  assert.match(migration, /bucket_id = 'recruitment-documents'/);
  assert.match(deliveryMigration, /document_request_sent_at timestamptz/);
  assert.match(actions, /enqueue_recruitment_document_request/);
  assert.match(actions, /solicitud de documentos fue programada/);
  assert.match(actions, /guardar nuevamente para reintentar/);
});

test("production cron sends queued document requests idempotently", async () => {
  const [migration, processor, route] = await Promise.all([
    readFile("supabase/migrations/202610050014_recruitment_document_request_outbox.sql", "utf8"),
    readFile("lib/recruitment/document-request-outbox.ts", "utf8"),
    readFile("app/api/webhook/route.ts", "utf8"),
  ]);

  assert.match(migration, /unique \(company_id, application_id\)/);
  assert.match(migration, /claim_recruitment_document_requests/);
  assert.match(migration, /complete_recruitment_document_request/);
  assert.match(processor, /SUPABASE_URL \?\? process\.env\.NEXT_PUBLIC_SUPABASE_URL/);
  assert.match(processor, /whatsapp_message_id: messageId/);
  assert.match(processor, /document_request_sent_at/);
  assert.match(route, /processRecruitmentDocumentRequests\(10\)/);
});

test("vacancy registration captures and exposes operational job details", async () => {
  const [actions, page, workspace] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
  ]);

  assert.match(actions, /requirements: optionalText\(formData, "requirements"\)/);
  assert.match(actions, /openings_count: openingsCount/);
  assert.match(actions, /T23:59:59\.999-06:00/);
  assert.match(actions, /La fecha límite debe ser válida y no puede estar vencida/);
  assert.match(page, /employment_type, description, requirements/);
  assert.match(workspace, /Requisitos del candidato/);
  assert.match(workspace, /Detalle de vacante/);
});

test("recruitment records can be permanently deleted without orphaning documents", async () => {
  const [migration, actions, workspace] = await Promise.all([
    readFile("supabase/migrations/202610050015_recruitment_permanent_deletion.sql", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
  ]);

  assert.match(migration, /delete_recruitment_job/);
  assert.match(migration, /delete_recruitment_candidate/);
  assert.match(migration, /job_has_employee/);
  assert.match(migration, /candidate_is_employee/);
  assert.match(migration, /grant execute[\s\S]*to authenticated/);
  assert.match(actions, /storage\.from\("recruitment-documents"\)\.remove\(paths\)/);
  assert.match(actions, /No se puede eliminar una vacante vinculada a personal contratado/);
  assert.match(actions, /No se puede eliminar un postulante que ya forma parte del personal/);
  assert.match(workspace, /Eliminar vacante definitivamente/);
  assert.match(workspace, /Eliminar postulante definitivamente/);
  assert.match(workspace, /window\.confirm/);
});

test("moving an application to preselection requests documents immediately", async () => {
  const [actions, processor] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("lib/recruitment/document-request-outbox.ts", "utf8"),
  ]);

  assert.match(actions, /\["profile_incomplete", "screening"\]/);
  assert.match(actions, /request_recruitment_documents/);
  assert.match(actions, /enqueue_recruitment_document_request/);
  assert.match(actions, /processRecruitmentDocumentRequests\(1\)/);
  assert.match(processor, /getMetaIntegrationAccessToken/);
  assert.match(processor, /select=phone_number_id,waba_id,company_id/);
  assert.match(processor, /WhatsApp credential unavailable/);
});


test("manual WhatsApp application conversion imports existing conversation documents", async () => {
  const actions = await readFile("app/(panel)/conversations/actions.ts", "utf8");

  assert.match(actions, /request_recruitment_documents/);
  assert.match(actions, /\.from\("messages"\)/);
  assert.match(actions, /\.not\("media_id", "is", null\)/);
  assert.match(actions, /storeRecruitmentWhatsAppDocument/);
  assert.match(actions, /imported_documents: importedDocuments/);
  assert.match(actions, /\.eq\("status", "pending"\)/);
});

test("existing WhatsApp files pause additional document requests until HR review", async () => {
  const [service, actions] = await Promise.all([
    readFile("lib/recruitment/whatsapp-service.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
  ]);
  assert.match(service, /message_type=in\.\(image,document\)/);
  assert.match(service, /storedMediaId\(message\)/);
  assert.match(service, /RR\.HH\. los revisará antes de solicitar información o documentos adicionales/);
  assert.match(service, /requirementId: null/);
  assert.match(actions, /documentsAwaitingReview/);
  assert.match(actions, /Ya existen archivos en el expediente/);
  assert.match(actions, /!documentsAwaitingReview && !documentsQueued/);
});

test("recruitment document classification is conservative and accent insensitive", () => {
  assert.equal(classifyRecruitmentDocument("CV María.pdf"), "resume");
  assert.equal(classifyRecruitmentDocument("Hoja de delincuencia vigente"), "criminal_record");
  assert.equal(classifyRecruitmentDocument("Cédula por delante.jpg"), "identity_front");
  assert.equal(classifyRecruitmentDocument("identificacion reverso.png"), "identity_back");
  assert.equal(classifyRecruitmentDocument("imagen recibida.jpg"), null);
});

test("recruitment images are recognized by content and matched to pending requirements", async () => {
  const [documents, page] = await Promise.all([
    readFile("lib/recruitment/whatsapp-documents.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
  ]);
  assert.match(documents, /recognizeRecruitmentImage/);
  assert.match(documents, /Stored recruitment document download failed/);
  assert.match(documents, /"reclassified" satisfies StoreRecruitmentDocumentResult/);
  assert.match(documents, /status=neq\.waived/);
  assert.match(documents, /input_image/);
  assert.match(documents, /identity_front/);
  assert.match(documents, /identity_back/);
  assert.match(documents, /document_kind=eq/);
  assert.match(documents, /classification_status: requirementId \? "classified" : "unclassified"/);
  assert.match(page, /seenConversationDocuments/);
  assert.match(documents, /OPENAI_VISION_MODEL/);
});

test("historic WhatsApp recruitment images can be analyzed from the dossier", async () => {
  const [actions, workspace] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
  ]);
  assert.match(actions, /analyzeRecruitmentConversationDocuments/);
  assert.match(actions, /assignConversationRecruitmentDocument/);
  assert.match(actions, /storeRecruitmentWhatsAppDocument/);
  assert.match(actions, /getMetaIntegrationAccessToken/);
  assert.match(actions, /historicRecruitmentMediaId/);
  assert.match(actions, /message\.media_id \?\? historicRecruitmentMediaId/);
  assert.match(actions, /results = \{ imported: 0, reclassified: 0, existing: 0/);
  assert.match(actions, /raw_payload/);
  assert.match(workspace, /Analizar archivos de WhatsApp/);
  assert.match(workspace, /ConversationDocumentClassificationForm/);
  assert.match(workspace, /source_message_id/);
  assert.match(await readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"), /admin\.from\("recruitment_whatsapp_sessions"\)/);
});

test("unidentified recruitment files remain available for manual classification", async () => {
  const [migration, service, actions, page, workspace] = await Promise.all([
    readFile("supabase/migrations/202610210002_recruitment_unclassified_documents.sql", "utf8"),
    readFile("lib/recruitment/whatsapp-service.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/page.tsx", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
  ]);

  assert.match(migration, /alter column requirement_id drop not null/);
  assert.match(migration, /classification_status in \('classified', 'unclassified'\)/);
  assert.match(migration, /classify_recruitment_candidate_document/);
  assert.match(migration, /requirement\.document_kind = document\.document_kind/);
  assert.match(service, /importEarlierConversationDocuments/);
  assert.match(service, /requirementId: null/);
  assert.match(service, /Archivo recibido y agregado a su expediente/);
  assert.doesNotMatch(service, /if \(!requirements\.length\) return null/);
  assert.match(actions, /classifyRecruitmentCandidateDocument/);
  assert.match(page, /recruitment_candidate_documents/);
  assert.match(page, /createSignedUrl/);
  assert.match(page, /candidate\.whatsapp_conversation_id/);
  assert.match(page, /candidate\.contact_id/);
  assert.match(page, /candidateByContact/);
  assert.match(page, /conversationRows\.data/);
  assert.match(page, /recruitment_whatsapp_sessions/);
  assert.match(page, /applicationByConversation/);
  assert.match(page, /applicationByConversation\.get\(message\.conversation_id\)/);
  assert.match(page, /importedFileNames/);
  assert.match(page, /message\.message_type === "document"/);
  assert.match(page, /download_url: `\/api\/messages\/\$\{message\.id\}\/media`/);
  assert.match(page, /documents=\{\[\.\.\.documents, \.\.\.conversationDocuments\]\}/);
  assert.match(workspace, /Sin identificar/);
  assert.match(workspace, /Asignar tipo/);
  assert.match(workspace, /!requirements\.length && !documents\.length/);
  assert.match(workspace, /document\.mime_type\.startsWith\("image\/"\)/);
  assert.match(workspace, /ats-document-thumbnail/);
  assert.match(workspace, /document\.persisted !== false/);
  assert.match(workspace, /Desde conversación de WhatsApp/);
});
