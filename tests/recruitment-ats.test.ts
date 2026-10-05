import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("ATS foundation separates candidates, applications, and employees by company", async () => {
  const [foundation, employeeTenantFk] = await Promise.all([
    readFile("supabase/migrations/202610050005_recruitment_ats_foundation.sql", "utf8"),
    readFile("supabase/migrations/202610050007_recruitment_employee_tenant_fk.sql", "utf8"),
  ]);
  const migration = `${foundation}\n${employeeTenantFk}`;

  assert.match(migration, /create table public\.recruitment_candidate_profiles/);
  assert.match(migration, /create table public\.recruitment_job_applications/);
  assert.match(migration, /create table public\.employee_profiles/);
  assert.match(migration, /foreign key \(candidate_id, company_id\)/);
  assert.match(migration, /foreign key \(job_id, company_id\)/);
  assert.match(migration, /foreign key \(stage_id, company_id\)/);
  assert.match(migration, /foreign key \(hr_person_id, company_id\)/);
  assert.match(migration, /unique \(company_id, candidate_id, job_id\)/);
});

test("ATS stages are configurable while preserving stable analytics categories", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050005_recruitment_ats_foundation.sql",
    "utf8"
  );

  assert.match(migration, /create table public\.recruitment_stage_definitions/);
  assert.match(migration, /category in \('new', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'\)/);
  assert.match(migration, /constraint recruitment_stage_company_key unique \(company_id, stage_key\)/);
  assert.match(migration, /seed_recruitment_stages/);
});

test("hiring is atomic and preserves recruitment history", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050005_recruitment_ats_foundation.sql",
    "utf8"
  );

  assert.match(migration, /change_recruitment_application_stage/);
  assert.match(migration, /for update/);
  assert.match(migration, /insert into public\.recruitment_application_stage_history/);
  assert.match(migration, /if stage_record\.category = 'hired'/);
  assert.match(migration, /insert into public\.hr_people/);
  assert.match(migration, /insert into public\.employee_profiles/);
  assert.match(migration, /employee_profile_application_key unique \(company_id, application_id\)/);
});

test("ATS data is protected by tenant RLS and recruiter roles", async () => {
  const migration = await readFile(
    "supabase/migrations/202610050005_recruitment_ats_foundation.sql",
    "utf8"
  );

  assert.match(migration, /enable row level security/g);
  assert.match(migration, /is_active_company_member\(company_id\)/);
  assert.match(migration, /has_company_role\(company_id, array\['owner', 'admin', 'manager'\]/);
  assert.doesNotMatch(migration, /grant (?:insert|update|delete) on public\.employee_profiles to authenticated/);
});

test("candidate intake creates the profile, application, and first history event atomically", async () => {
  const [foundation, candidateReuse] = await Promise.all([
    readFile("supabase/migrations/202610050005_recruitment_ats_foundation.sql", "utf8"),
    readFile("supabase/migrations/202610050006_recruitment_candidate_reuse.sql", "utf8"),
  ]);
  const migration = `${foundation}\n${candidateReuse}`;

  assert.match(migration, /create_recruitment_candidate_application/);
  assert.match(migration, /insert into public\.recruitment_candidate_profiles/);
  assert.match(migration, /insert into public\.recruitment_job_applications/);
  assert.match(migration, /'Postulación creada'/);
  assert.match(migration, /target_source not in \('manual', 'whatsapp', 'form', 'referral', 'import'\)/);
  assert.match(candidateReuse, /select candidate\.id into created_candidate_id/);
  assert.match(candidateReuse, /profile_completion_percentage = greatest/);
  assert.match(migration, /unique \(company_id, candidate_id, job_id\)|recruitment_application_candidate_job_key/);
});