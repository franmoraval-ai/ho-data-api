import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("client lifecycle transitions are internal-only and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290009_company_lifecycle_management.sql",
    "utf8"
  );

  assert.match(sql, /public\.is_internal_operator\(\)/);
  assert.match(sql, /target_lifecycle not in \('customer', 'paused', 'churned'\)/);
  assert.match(sql, /company\.is_internal = false/);
  assert.match(sql, /operator_company_id/);
  assert.match(sql, /'company\.lifecycle_updated'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.companies/);
});

test("the client portfolio separates current and finalized companies", async () => {
  const [listPage, detailPage] = await Promise.all([
    readFile("app/(panel)/clients/page.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
  ]);

  assert.match(listPage, /clientsQuery\.eq\("lifecycle", "churned"\)/);
  assert.match(listPage, /clientsQuery\.in\("lifecycle", \["customer", "paused"\]\)/);
  assert.match(detailPage, /setCompanyLifecycle/);
  assert.match(detailPage, /value="churned"/);
});

test("client profile updates are authorized, scoped, and audited", async () => {
  const [actions, editor, detailPage] = await Promise.all([
    readFile("app/(panel)/clients/[id]/actions.ts", "utf8"),
    readFile("app/(panel)/clients/[id]/client-profile-editor.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
  ]);

  assert.match(actions, /saveClientProfile/);
  assert.match(actions, /authorizeCompany\(formData\.get\("company_id"\)\)/);
  assert.match(actions, /\.from\("companies"\)[\s\S]*\.eq\("id", authorization\.companyId\)[\s\S]*\.eq\("is_internal", false\)/);
  assert.match(actions, /action: "company\.profile_updated"/);
  assert.match(actions, /const name = String\(formData\.get\("name"\)/);
  assert.match(actions, /\.update\(\{[\s\S]*name,/);
  assert.match(actions, /nextRenewalAt < startedAt/);
  assert.match(editor, /useActionState\(saveClientProfile/);
  assert.match(editor, /name="name" required/);
  assert.match(editor, /aria-live="polite"/);
  assert.match(detailPage, /<ClientProfileEditor/);
});

test("client portfolio supports search and renewal prioritization", async () => {
  const [portfolio, page] = await Promise.all([
    readFile("app/(panel)/clients/client-portfolio.tsx", "utf8"),
    readFile("app/(panel)/clients/page.tsx", "utf8"),
  ]);

  assert.match(portfolio, /30 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(portfolio, /normalize\("NFD"\)/);
  assert.match(portfolio, /if \(ended \|\| !client\.next_renewal_at\) return null/);
  assert.match(portfolio, /Renovación en 30 días/);
  assert.match(portfolio, /renewalStatus === "overdue" \? "Vencida" : "Próxima"/);
  assert.match(portfolio, /setRenewalOnly\(false\)/);
  assert.match(page, /<ClientPortfolio/);
  assert.match(page, /referenceDate=\{new Date\(\)\.toISOString\(\)\}/);
});

test("client assistants are editable, tenant-scoped, assigned, and audited", async () => {
  const [actions, configurator, detailPage] = await Promise.all([
    readFile("app/(panel)/clients/[id]/actions.ts", "utf8"),
    readFile("components/bot-configurator.tsx", "utf8"),
    readFile("app/(panel)/clients/[id]/page.tsx", "utf8"),
  ]);

  assert.match(actions, /saveAssistantConfiguration/);
  assert.match(actions, /authorizeCompany\(formData\.get\("company_id"\)\)/);
  assert.match(actions, /\.from\("assistants"\)[\s\S]*\.eq\("company_id", authorization\.companyId\)/);
  assert.match(actions, /\.from\("whatsapp_numbers"\)[\s\S]*\.eq\("mode", "commercial"\)/);
  assert.match(actions, /action: active \? "assistant\.configured" : "assistant\.paused"/);
  assert.doesNotMatch(actions, /details: \{[^}]*system_prompt/);
  assert.match(configurator, /name="system_prompt"/);
  assert.match(configurator, /name="active"/);
  assert.match(configurator, /name="whatsapp_number_ids"/);
  assert.match(detailPage, /<BotConfigurator/);
});

test("company owners and admins can manage only their own assistant", async () => {
  const [page, actions, settings, dashboard, sidebar] = await Promise.all([
    readFile("app/(panel)/settings/assistant/page.tsx", "utf8"),
    readFile("app/(panel)/settings/assistant/actions.ts", "utf8"),
    readFile("app/(panel)/settings/page.tsx", "utf8"),
    readFile("app/(panel)/dashboard/page.tsx", "utf8"),
    readFile("components/app-sidebar.tsx", "utf8"),
  ]);

  assert.match(page, /if \(!canManageUsers\(membership\.role\)\)/);
  assert.match(page, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(page, /<BotConfigurator/);
  assert.match(actions, /requestedCompanyId !== membership\.companyId/);
  assert.doesNotMatch(actions, /membership\.isInternal/);
  assert.match(actions, /!canManageUsers\(membership\.role\)/);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(actions, /assistant\.self_service_configured/);
  assert.doesNotMatch(actions, /META_|token_ciphertext|SUPABASE_SECRET_KEY/);
  assert.match(settings, /href="\/settings\/assistant"/);
  assert.match(dashboard, /Centro de comando del bot/);
  assert.match(dashboard, /assistantStatus/);
  assert.match(dashboard, /href="\/settings\/assistant"/);
  assert.match(sidebar, /label: "Bot de WhatsApp"/);
  assert.match(sidebar, /\["owner", "admin"\]\.includes\(role\)/);
  assert.match(dashboard, /commercialAssistantStatus/);
  assert.match(dashboard, /Administra el bot que recibe y atiende/);
});
