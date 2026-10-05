import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("lead archiving is reversible, tenant-aware, and audited", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290006_lead_archiving.sql",
    "utf8"
  );

  assert.match(sql, /add column archived_at timestamptz/);
  assert.match(sql, /create or replace function public\.set_lead_archived/);
  assert.match(sql, /public\.has_company_role\([\s\S]*lead_company_id/);
  assert.match(sql, /'lead\.archived'/);
  assert.match(sql, /'lead\.restored'/);
  assert.match(sql, /public\.record_audit_event/);
  assert.doesNotMatch(sql, /delete from public\.leads/);
});

test("active commercial views exclude archived opportunities", async () => {
  const [prospects, leads, analytics] = await Promise.all([
    readFile("app/(panel)/prospects/page.tsx", "utf8"),
    readFile("app/(panel)/leads/page.tsx", "utf8"),
    readFile("app/(panel)/analytics/page.tsx", "utf8"),
  ]);

  assert.match(prospects, /\.is\("archived_at", null\)/);
  assert.match(leads, /leadsQuery\.is\("archived_at", null\)/);
  assert.match(leads, /leadsQuery\.not\("archived_at", "is", null\)/);
  assert.equal(analytics.match(/\.is\("archived_at", null\)/g)?.length, 2);
});

test("pipeline filters are localized, announced, and recoverable", async () => {
  const pipeline = await readFile(
    "app/(panel)/leads/pipeline-board.tsx",
    "utf8"
  );

  assert.match(pipeline, /key: "new", label: "Nuevo"/);
  assert.match(pipeline, /key: "won", label: "Ganado"/);
  assert.match(pipeline, /aria-live="polite"/);
  assert.match(pipeline, /aria-label="Limpiar búsqueda"/);
  assert.match(pipeline, /No hay oportunidades que coincidan con los filtros\./);
  assert.match(pipeline, /setFollowUpOnly\(false\)/);
});

test("pipeline highlights active leads without activity for seven days", async () => {
  const [pipeline, page] = await Promise.all([
    readFile("app/(panel)/leads/pipeline-board.tsx", "utf8"),
    readFile("app/(panel)/leads/page.tsx", "utf8"),
  ]);

  assert.match(pipeline, /7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(pipeline, /!\["won", "lost"\]\.includes/);
  assert.match(pipeline, /Sin actividad 7 días/);
  assert.match(pipeline, /setStaleOnly\(false\)/);
  assert.match(pipeline, /className="stale-badge"/);
  assert.match(page, /referenceDate=\{new Date\(\)\.toISOString\(\)\}/);
});

test("commercial views confirm before archiving opportunities", async () => {
  const [pipeline, prospects] = await Promise.all([
    readFile("app/(panel)/leads/pipeline-board.tsx", "utf8"),
    readFile("app/(panel)/prospects/prospect-table.tsx", "utf8"),
  ]);

  assert.match(pipeline, /!archived && !window\.confirm/);
  assert.match(pipeline, /Podrás restaurarla desde el historial/);
  assert.match(prospects, /!window\.confirm/);
  assert.match(prospects, /Podrás restaurarla desde el historial/);
});

test("archived opportunities can be permanently deleted without deleting their contact", async () => {
  const [actions, pipeline] = await Promise.all([
    readFile("app/(panel)/leads/actions.ts", "utf8"),
    readFile("app/(panel)/leads/pipeline-board.tsx", "utf8"),
  ]);

  assert.match(actions, /export async function deleteArchivedLead/);
  assert.match(actions, /\.not\("archived_at", "is", null\)/);
  assert.match(actions, /from\("notifications"\)[\s\S]*from\("leads"\)/);
  assert.match(actions, /action: "lead\.deleted"/);
  assert.doesNotMatch(actions, /from\("contacts"\)\.delete/);
  assert.doesNotMatch(actions, /from\("conversations"\)\.delete/);
  assert.match(pipeline, /action=\{deleteArchivedLead\}/);
  assert.match(pipeline, /El contacto y la conversación se conservarán/);
});

test("prospect table supports search, stage filtering, and activity context", async () => {
  const [table, page] = await Promise.all([
    readFile("app/(panel)/prospects/prospect-table.tsx", "utf8"),
    readFile("app/(panel)/prospects/page.tsx", "utf8"),
  ]);

  assert.match(table, /normalize\("NFD"\)/);
  assert.match(table, /prospect\.contact_person/);
  assert.match(table, /prospect\.business_name/);
  assert.match(table, /prospect\.need_summary/);
  assert.match(table, /stage !== "all"/);
  assert.match(table, /dateTime=\{prospect\.updated_at\}/);
  assert.match(table, /action=\{setLeadArchived\}/);
  assert.match(table, /setStage\("all"\)/);
  assert.match(page, /<ProspectTable/);
});