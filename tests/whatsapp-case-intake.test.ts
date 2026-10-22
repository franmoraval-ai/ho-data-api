import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  detectAgentModality,
  detectArmedService,
  detectWhatsAppCaseProcess,
  getWhatsAppCaseRequirements,
  privateSecurityAssistantPrompt,
  simpleAgentIntakeMessage,
} from "../lib/cases/whatsapp-intake.ts";

test("case intake classifies the supported operational requests", () => {
  assert.equal(detectWhatsAppCaseProcess("Quiero inscribir un oficial"), "inscripcion_agente_seguridad");
  assert.equal(detectWhatsAppCaseProcess("Necesito renovar la credencial"), "renovacion_agente_seguridad");
  assert.equal(detectWhatsAppCaseProcess("Necesito excluir un agente"), "exclusion_agente_seguridad");
  assert.equal(detectWhatsAppCaseProcess("Consultar estado del trámite"), "seguimiento_tramite");
  assert.equal(detectWhatsAppCaseProcess("Hola"), null);
});

test("official checklists distinguish required and conditional items", () => {
  const registration = getWhatsAppCaseRequirements("inscripcion_agente_seguridad");
  const exclusion = getWhatsAppCaseRequirements("exclusion_agente_seguridad");

  assert.ok(registration.some((item) => item.key === "cedula_frente" && item.required));
  assert.ok(registration.some((item) => item.key === "cedula_reverso" && item.required));
  assert.ok(registration.some((item) => item.key === "examen_psicologico" && item.required));
  assert.ok(registration.some((item) => item.key === "antecedentes_penales" && item.required));
  assert.ok(registration.some((item) => item.key === "titulo_educacion" && item.required));
  assert.ok(exclusion.some((item) => item.key === "certificacion_ccss" && item.required));
  assert.ok(exclusion.some((item) => item.key === "credencial_agente" && item.required));
});

test("the private security prompt prevents impersonation and unsafe collection", () => {
  assert.match(privateSecurityAssistantPrompt, /recopilar información y documentos/);
  assert.match(privateSecurityAssistantPrompt, /No eres funcionario ni representante/);
  assert.match(privateSecurityAssistantPrompt, /Nunca solicites contraseñas/);
  assert.match(privateSecurityAssistantPrompt, /una sola pregunta breve a la vez/);
  assert.match(privateSecurityAssistantPrompt, /solicita únicamente el siguiente dato o comprobante faltante/);
  assert.match(privateSecurityAssistantPrompt, /escribe cancelar/);
  assert.match(privateSecurityAssistantPrompt, /https:\/\/www\.controlpas\.go\.cr/);
  assert.match(simpleAgentIntakeMessage, /nombre completo/);
  assert.match(simpleAgentIntakeMessage, /paso a paso/);
  assert.doesNotMatch(simpleAgentIntakeMessage, /4\. \*CON ARMA\* o \*SIN ARMA\*/);
  assert.match(simpleAgentIntakeMessage, /autorización final corresponde al Ministerio/);
});

test("conversation automation migration supports human takeover", async () => {
  const migration = await readFile(
    "supabase/migrations/202610020003_conversation_automation_control.sql",
    "utf8"
  );

  assert.match(migration, /automation_paused boolean not null default false/);
  assert.match(migration, /automation_paused_by uuid references auth\.users/);
  assert.match(migration, /case_files_conversation_status_idx/);
});

test("the webhook creates one tenant-scoped case and seeds its checklist", async () => {
  const [route, service] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile("lib/cases/whatsapp-case-service.ts", "utf8"),
  ]);

  assert.match(route, /ensureWhatsAppCase/);
  assert.match(route, /automationPaused/);
  assert.match(route, /reply_sent: false, automation_paused: true/);
  assert.match(route, /requestsHumanSupport/);
  assert.match(route, /flow: "human_handoff"/);
  assert.ok(
    route.indexOf("if (requestsHumanSupport(incomingText))") <
      route.indexOf("const recruitmentIntake = await handleRecruitmentWhatsAppIntake"),
    "human handoff must be handled before specialized bots"
  );
  assert.match(route, /isFirstAssistantReply/);
  assert.match(route, /assistant\?\.welcome_message/);
  assert.match(service, /company_id=eq/);
  assert.match(service, /conversation_id=eq/);
  assert.match(service, /status=not\.in\.\(completed,cancelled\)/);
  assert.match(service, /existingCases\.find\(\(caseFile\) => caseFile\.status === "ready_to_submit"\)/);
  assert.match(service, /on_conflict=company_id,case_file_id,requirement_key/);
  assert.match(service, /source: "whatsapp"/);
  assert.match(service, /const selectedProcess = detectedProcess;/);
  assert.doesNotMatch(service, /options\.hasMedia \? "otro"/);
  assert.match(service, /official_sources/);
  assert.match(service, /requirement_key=in\.\(examen_armas,portacion_vigente\)/);
  assert.match(service, /status: armedService \? "missing" : "not_applicable"/);
});

test("WhatsApp documents are validated and stored privately for human review", async () => {
  const [route, media] = await Promise.all([
    readFile("app/api/webhook/route.ts", "utf8"),
    readFile("lib/cases/whatsapp-media.ts", "utf8"),
  ]);

  assert.match(route, /storeWhatsAppCaseMedia/);
  assert.match(route, /document\?: \{ id\?: string/);
  assert.match(media, /maxCaseDocumentBytes/);
  assert.match(media, /hasValidCaseDocumentSignature/);
  assert.match(media, /storage\/v1\/object\/case-documents/);
  assert.match(media, /requirement_id: options\.requirementId \?\? null/);
  assert.match(media, /source: "whatsapp"/);
  assert.match(media, /whatsapp_message_id: options\.whatsappMessageId/);
  assert.match(media, /method: "DELETE"/);
  assert.match(media, /status: "received"/);
  assert.match(route, /expectedRequirement\.status = "received"/);
  assert.match(route, /status: "ready_for_review"/);
  assert.match(route, /mediaProgressReply/);
  assert.match(route, /Ahora envíe/);
  assert.match(route, /Cédula recibida en un solo PDF para validar ambas caras/);
});

test("Siempre al Día gets only its own private-security assistant and case module", async () => {
  const migration = (
    await Promise.all([
      readFile("supabase/migrations/202610020004_siempre_al_dia_case_assistant.sql", "utf8"),
      readFile("supabase/migrations/202610020005_siempre_al_dia_agent_intake.sql", "utf8"),
      readFile("supabase/migrations/202610020007_simplify_agent_intake.sql", "utf8"),
    ])
  ).join("\n");

  assert.match(migration, /c4028a87-23ba-444e-8501-98e6d086bf65/);
  assert.match(migration, /phone_number_id = '1384958634700262'/);
  assert.match(migration, /No eres funcionario ni representante/);
  assert.match(migration, /Nunca solicites contraseñas/);
  assert.match(migration, /una sola pregunta breve a la vez/);
  assert.match(migration, /module\.slug = 'expedientes'/);
  assert.match(migration, /security_agent_registration/);
  assert.match(migration, /inscripción, renovación, exclusión o seguimiento/);
  assert.match(migration, /1\. Nombre completo/);
  assert.match(migration, /Si indicó SIN ARMA/);
  assert.doesNotMatch(migration, /update public\.whatsapp_numbers\s+set[\s\S]*where phone_number_id <>/);
});

test("obsolete personal-portation test cases are archived without deleting history", async () => {
  const migration = await readFile(
    "supabase/migrations/202610020006_archive_obsolete_siempre_al_dia_cases.sql",
    "utf8"
  );

  assert.match(migration, /c4028a87-23ba-444e-8501-98e6d086bf65/);
  assert.match(migration, /process_type in/);
  assert.match(migration, /status = 'cancelled'/);
  assert.match(migration, /is_active = false/);
  assert.doesNotMatch(migration, /delete from/);
});

test("agent intake recognizes the modality before requesting documents", () => {
  assert.equal(detectAgentModality("Es un oficial de seguridad patrimonial"), "seguridad_patrimonial");
  assert.equal(detectAgentModality("Custodia y transporte de valores"), "custodia_transporte_valores");
  assert.equal(detectAgentModality("Trabajará con unidad canina"), "seguridad_canina");
  assert.equal(detectAgentModality("Aún no sé"), null);
});

test("agent intake enables firearm documents only when needed", () => {
  assert.equal(detectArmedService("Voy a trabajar CON ARMA"), true);
  assert.equal(detectArmedService("El trámite es sin arma"), false);
  assert.equal(detectArmedService("Es una renovación"), null);

  const requirements = getWhatsAppCaseRequirements("inscripcion_agente_seguridad");
  assert.ok(requirements.some((item) => item.key === "examen_armas" && !item.required));
  assert.ok(requirements.some((item) => item.key === "portacion_vigente" && !item.required));
});

test("expanded document checklist preserves both received ID images", async () => {
  const migration = await readFile(
    "supabase/migrations/202610020008_expand_agent_document_checklist.sql",
    "utf8"
  );

  assert.match(migration, /'cedula_frente'/);
  assert.match(migration, /'cedula_reverso'/);
  assert.match(migration, /'antecedentes_penales'/);
  assert.match(migration, /'titulo_educacion'/);
  assert.match(migration, /legacy\.requirement_key = 'identificacion'/);
  assert.match(migration, /legacy\.requirement_key = 'curso_seguridad_privada'/);
  assert.doesNotMatch(migration, /delete from/);
});

test("Siempre al Día requires the advance SINPE receipt without resetting existing files", async () => {
  const migration = await readFile(
    "supabase/migrations/202610020009_require_sinpe_payment_receipt.sql",
    "utf8"
  );

  assert.match(migration, /'comprobante_pago_sinpe'/);
  assert.match(migration, /'Captura del depósito SINPE por ₡35\.000'/);
  assert.match(migration, /requirement\.position \+ 1/);
  assert.match(migration, /se paga por adelantado mediante SINPE/);
  assert.match(migration, /captura debe recibirse como imagen/);
  assert.doesNotMatch(migration, /delete from/);
  assert.doesNotMatch(migration, /on conflict[\s\S]*status = excluded\.status/);
});

test("human review enables payment only when the case is ready to process", async () => {
  const [migration, actions, route] = await Promise.all([
    readFile("supabase/migrations/202610020010_review_before_sinpe_payment.sql", "utf8"),
    readFile("app/(panel)/modules/[slug]/case-actions.ts", "utf8"),
    readFile("app/api/webhook/route.ts", "utf8"),
  ]);

  assert.match(migration, /'ready_to_submit'/);
  assert.match(migration, /No solicites pagos durante la recopilación/);
  assert.match(migration, /delete from public\.case_requirements/);
  assert.match(actions, /status === "ready_to_submit"/);
  assert.match(actions, /Recibe todos los requisitos obligatorios/);
  assert.match(actions, /\["received", "approved", "not_applicable"\]/);
  assert.match(actions, /controlPasValidation\?\.status !== "approved"/);
  assert.match(actions, /Sube una imagen de ControlPAS antes de aprobar/);
  assert.match(actions, /Debe recibirse una imagen del depósito SINPE antes de aprobar/);
  assert.match(actions, /paymentRequestMessage/);
  assert.match(actions, /controlPasApplicantCaption/);
  assert.match(actions, /\/media/);
  assert.match(actions, /type: "image"/);
  assert.match(actions, /Captura de ControlPAS y solicitud de depósito enviadas/);
  assert.match(actions, /let deliveryConversationId = conversation\.id/);
  assert.match(actions, /\.eq\("contact_id", contactId\)/);
  assert.match(actions, /status: "open"/);
  assert.match(actions, /conversation_id: deliveryConversationId/);
  assert.match(actions, /caseFile\.status !== "ready_to_submit"/);
  assert.match(route, /caseFile\.status === "ready_to_submit"/);
  assert.match(route, /depósito queda pendiente de validación humana/);
  assert.match(migration, /'validacion_controlpas'/);
  assert.match(migration, /Nunca solicites validacion_controlpas al cliente/);
});

test("bot configuration independently assigns automation to all selected WhatsApp numbers", async () => {
  const [clientActions, selfServiceActions] = await Promise.all([
    readFile("app/(panel)/clients/[id]/actions.ts", "utf8"),
    readFile("app/(panel)/settings/assistant/actions.ts", "utf8"),
  ]);

  for (const [actions, companyScope] of [
    [clientActions, "authorization\\.companyId"],
    [selfServiceActions, "membership\\.companyId"],
  ]) {
    const clearOnlyThisBot = new RegExp(
      `update\\(\\{ assistant_id: null \\}\\)[\\s\\S]*?eq\\("company_id", ${companyScope}\\)[\\s\\S]*?eq\\("mode", "commercial"\\)[\\s\\S]*?eq\\("assistant_id", savedAssistantId\\)`
    );
    const assignSelectedNumbersOnlyWhenActive = new RegExp(
      `if \\(active && whatsappNumberIds\\.length\\) \\{[\\s\\S]*?update\\(\\{ assistant_id: savedAssistantId \\}\\)[\\s\\S]*?in\\("id", whatsappNumberIds\\)[\\s\\S]*?eq\\("company_id", ${companyScope}\\)[\\s\\S]*?eq\\("mode", "commercial"\\)`
    );

    assert.match(actions, clearOnlyThisBot);
    assert.match(actions, assignSelectedNumbersOnlyWhenActive);
    assert.match(actions, /replacedAssistantIds/);
  }
});


test("bot configurator shows active and inactive status for every WhatsApp number", async () => {
  const configurator = await readFile("components/bot-configurator.tsx", "utf8");

  assert.match(configurator, /assignedNumbers/);
  assert.match(configurator, /Estado del bot por número/);
  assert.match(configurator, /Activo en/);
  assert.match(configurator, /Este bot está activo aquí/);
  assert.match(configurator, /Bot inactivo/);
  assert.match(configurator, /name="whatsapp_number_ids"/);
  assert.match(configurator, /numbers\.map/);
});

test("response SLA is configurable and applied per WhatsApp number", async () => {
  const [migration, settings, actions, operations, conversations] = await Promise.all([
    readFile("supabase/migrations/202610220002_whatsapp_number_response_sla.sql", "utf8"),
    readFile("app/(panel)/settings/assistant/page.tsx", "utf8"),
    readFile("app/(panel)/settings/assistant/actions.ts", "utf8"),
    readFile("app/(panel)/webhooks/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
  ]);

  assert.match(migration, /response_sla_minutes integer not null default 30/);
  assert.match(migration, /between 5 and 1440/);
  assert.match(settings, /saveWhatsAppNumberSla/);
  assert.match(settings, /Tiempo máximo de respuesta/);
  assert.match(actions, /eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /whatsapp_number\.response_sla_updated/);
  assert.match(operations, /Fuera de SLA/);
  assert.match(operations, /row\.wait_minutes >= responseSlaMinutes/);
  assert.match(conversations, /waitMinutes >= selectedResponseSlaMinutes/);
});


test("bot toggle clears its own assignments before assigning and activating selected numbers", async () => {
  const paths = [
    "app/(panel)/clients/[id]/actions.ts",
    "app/(panel)/settings/assistant/actions.ts",
  ];

  for (const actions of await Promise.all(paths.map((path) => readFile(path, "utf8")))) {
    const clearAssignments = Math.max(
      actions.indexOf("const previousAssignments"),
      actions.indexOf("const cleared")
    );
    const assignSelected = actions.indexOf("const assignment");
    const activateSelected = actions.indexOf("const activation");

    assert.match(actions, /active: false/);
    assert.ok(clearAssignments > -1);
    assert.ok(clearAssignments < assignSelected);
    assert.ok(assignSelected < activateSelected);
    assert.match(actions, /active: active && whatsappNumberIds\.length > 0/);
  }
});


test("a conversation can be sent manually to recruitment applications", async () => {
  const [page, actions] = await Promise.all([
    readFile("app/(panel)/conversations/page.tsx", "utf8"),
    readFile("app/(panel)/conversations/actions.ts", "utf8"),
  ]);

  assert.match(page, /sendConversationToApplications/);
  assert.match(page, /Enviar a postulaciones/);
  assert.match(page, /Vacante para la postulación/);
  assert.match(page, /recruitment_job_openings/);
  assert.match(actions, /export async function sendConversationToApplications/);
  assert.match(actions, /create_recruitment_whatsapp_application/);
  assert.match(actions, /target_conversation_id: conversation\.id/);
  assert.match(actions, /recruitment\.application_created_from_conversation/);
  assert.match(actions, /redirect\("\/modules\/recruitment"\)/);
  assert.doesNotMatch(page, /Crear expediente/);
});
