import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { cleanCaseDocumentName, hasValidCaseDocumentSignature } from "../lib/cases/documents.ts";
import {
  getNextWhatsAppCaseRequirement,
  getWhatsAppCaseRequirements,
  isValidSinpeReceiptMessage,
  simpleAgentIntakeMessage,
} from "../lib/cases/whatsapp-intake.ts";

const migrationPath = "supabase/migrations/202610020001_case_management_foundation.sql";

test("case management registers an activatable dashboard module", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /insert into public\.dashboard_modules/);
  assert.match(sql, /'expedientes'/);
  assert.match(sql, /'\/modules\/expedientes'/);
  assert.doesNotMatch(sql, /insert into public\.company_dashboard_modules/);
});

test("case records preserve tenant and parent boundaries", async () => {
  const sql = await readFile(migrationPath, "utf8");
  for (const table of ["case_files", "case_requirements", "case_documents", "case_status_events"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(sql, /is_active_company_member\(company_id\)/);
  assert.match(sql, /case_file\.id = case_file_id and case_file\.company_id = company_id/);
  assert.match(sql, /requirement\.case_file_id = case_file_id/);
  assert.match(sql, /contact\.id = contact_id and contact\.company_id = company_id/);
  assert.match(sql, /conversation\.id = conversation_id and conversation\.company_id = company_id/);
  assert.match(sql, /array\['owner', 'admin', 'manager', 'agent'\]::text\[\]/);
  assert.doesNotMatch(sql, /grant (update|delete) on public\.case_status_events/);
});

test("case documents stay private and constrained", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /'case-documents',[\s\S]*false,[\s\S]*10485760/);
  assert.match(sql, /size_bytes > 0 and size_bytes <= 10485760/);
  assert.match(sql, /'application\/pdf', 'image\/jpeg', 'image\/png', 'image\/webp'/);
  assert.match(sql, /storage\.foldername\(name\)\)\[1\]\)::uuid/);
  assert.match(sql, /storage\.foldername\(name\)\)\[2\]\)::uuid/);
  assert.match(sql, /owner_id = \(select auth\.uid\(\)::text\)/);
  assert.doesNotMatch(sql, /grant update on public\.case_documents/);
});

test("case workflow includes intake, review, incident, and completion states", async () => {
  const sql = await readFile(migrationPath, "utf8");
  for (const status of ["new", "collecting", "incomplete", "ready_for_review", "in_review", "submitted", "incident", "completed", "cancelled"]) {
    assert.match(sql, new RegExp(`'${status}'`));
  }
  assert.match(sql, /status in \('missing', 'received', 'approved', 'rejected', 'not_applicable'\)/);
});

test("case status changes are atomic and keep an append-only event", async () => {
  const sql = await readFile(migrationPath, "utf8");
  assert.match(sql, /function public\.change_case_file_status/);
  assert.match(sql, /for update;/);
  assert.match(sql, /update public\.case_files/);
  assert.match(sql, /insert into public\.case_status_events/);
  assert.match(sql, /actor_id[\s\S]*\(select auth\.uid\(\)\)/);
  assert.match(sql, /grant execute on function public\.change_case_file_status/);
});

test("case actions authorize module, role, and tenant", async () => {
  const actions = await readFile("app/(panel)/modules/[slug]/case-actions.ts", "utf8");
  assert.match(actions, /canManageCases\(membership\.role\)/);
  assert.match(actions, /hasCompanyDashboardModule\(membership\.companyId, "expedientes"\)/);
  assert.match(actions, /target_company_id: membership\.companyId/);
  assert.match(actions, /revalidatePath\("\/modules\/expedientes"\)/);
});

test("case document validation checks signatures and sanitizes names", async () => {
  const pdf = new File([new TextEncoder().encode("%PDF-1.7")], "solicitud.pdf", { type: "application/pdf" });
  const fakePdf = new File(["not a pdf"], "fake.pdf", { type: "application/pdf" });
  const webp = new File([new TextEncoder().encode("RIFF1234WEBP")], "foto.webp", { type: "image/webp" });
  assert.equal(await hasValidCaseDocumentSignature(pdf), true);
  assert.equal(await hasValidCaseDocumentSignature(fakePdf), false);
  assert.equal(await hasValidCaseDocumentSignature(webp), true);
  assert.equal(cleanCaseDocumentName("../cédula?.pdf"), "c_dula_.pdf");
});

test("case document actions scope ownership and compensate failed metadata", async () => {
  const actions = await readFile("app/(panel)/modules/[slug]/case-actions.ts", "utf8");
  assert.match(actions, /export async function uploadCaseDocument/);
  assert.match(actions, /export async function deleteCaseDocument/);
  assert.match(actions, /`\$\{membership\.companyId\}\/\$\{caseFileId\}\//);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /if \(metadataError\) \{[\s\S]*\.remove\(\[storagePath\]\)/);
});

test("case actions support tenant-scoped editing, review, and permanent deletion", async () => {
  const actions = await readFile("app/(panel)/modules/[slug]/case-actions.ts", "utf8");
  const workspace = await readFile("app/(panel)/modules/[slug]/case-workspace.tsx", "utf8");
  assert.match(actions, /export async function updateCaseFile/);
  assert.match(actions, /export async function updateCaseRequirement/);
  assert.match(actions, /export async function deleteCaseFile/);
  assert.match(actions, /createAdminClient\(\)[\s\S]*from\("case_files"\)[\s\S]*\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /admin\.storage\.from\("case-documents"\)/);
  assert.match(actions, /count === 0[\s\S]*status: "missing"/);
  assert.match(workspace, /formAction=\{deleteAction\}/);
  assert.match(workspace, /Eliminar expediente de/);
});

test("case detail exposes WhatsApp provenance, requirements, images, and history", async () => {
  const page = await readFile("app/(panel)/modules/[slug]/cases/[id]/page.tsx", "utf8");
  const documents = await readFile("app/(panel)/modules/[slug]/cases/[id]/document-manager.tsx", "utf8");
  const details = await readFile("app/(panel)/modules/[slug]/cases/[id]/case-details-manager.tsx", "utf8");
  assert.match(page, /source, due_at, submitted_at, completed_at/);
  assert.match(page, /from\("case_requirements"\)/);
  assert.match(page, /from\("case_status_events"\)/);
  assert.match(page, /\/conversations\?conversation=/);
  assert.match(documents, /case-document-preview/);
  assert.match(documents, /Recibido por WhatsApp/);
  assert.match(documents, /whatsapp_message_id/);
  assert.match(details, /index=\{index \+ 1\}/);
  assert.match(details, /resolvedCount/);
  assert.match(details, /role="progressbar"/);
  assert.match(page, /renovacion_agente_seguridad: "Renovación de agente de seguridad"/);
});

test("WhatsApp intake requests SINPE only after human review enables it", () => {
  const requirements = getWhatsAppCaseRequirements("inscripcion_agente_seguridad");
  assert.equal(requirements.some((requirement) => requirement.key === "comprobante_pago_sinpe"), false);
  assert.doesNotMatch(simpleAgentIntakeMessage, /₡35\.000/);

  const pending = [...requirements.map((requirement) => ({
    requirement_key: requirement.key,
    required: requirement.required,
    status: "approved",
  })), {
    requirement_key: "comprobante_pago_sinpe",
    required: true,
    status: "missing",
  }];
  assert.equal(
    getNextWhatsAppCaseRequirement([...pending].reverse())?.requirement_key,
    "comprobante_pago_sinpe"
  );
  assert.equal(isValidSinpeReceiptMessage("image"), true);
  assert.equal(isValidSinpeReceiptMessage("document"), false);
  assert.equal(isValidSinpeReceiptMessage("text"), false);
});

test("Siempre al Día may disclose its price without requesting early payment", async () => {
  const migration = await readFile(
    "supabase/migrations/202610130001_siempre_al_dia_price_policy.sql",
    "utf8"
  );

  assert.match(migration, /₡35\.000 \(treinta y cinco mil colones\)/);
  assert.match(migration, /Informar el precio no equivale a solicitar el pago/);
  assert.match(migration, /El pago se realiza por SINPE Móvil/);
  assert.match(migration, /número se comunica únicamente al final del proceso/);
  assert.match(migration, /ad000000-0000-4000-8000-000000000001/);
});
