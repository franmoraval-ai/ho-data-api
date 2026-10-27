import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  isRecruitmentJobAcceptingApplications,
  isRecruitmentJobHistorical,
  recruitmentJobStatusLabel,
} from "../lib/recruitment/job-status.ts";

const now = Date.parse("2026-10-27T12:00:00.000Z");
const future = "2026-11-30T12:00:00.000Z";
const expired = "2026-10-01T12:00:00.000Z";

test("closed vacancies remain in history and cannot receive applications", () => {
  const closed = { status: "closed", closes_at: null };
  assert.equal(isRecruitmentJobAcceptingApplications(closed, now), false);
  assert.equal(isRecruitmentJobHistorical(closed, now), true);
  assert.equal(recruitmentJobStatusLabel(closed, now), "Cerrada");
});

test("published vacancies expire by deadline and are counted correctly", () => {
  const open = { status: "published", closes_at: future };
  const past = { status: "published", closes_at: expired };
  assert.equal(isRecruitmentJobAcceptingApplications(open, now), true);
  assert.equal(isRecruitmentJobHistorical(open, now), false);
  assert.equal(isRecruitmentJobAcceptingApplications(past, now), false);
  assert.equal(isRecruitmentJobHistorical(past, now), true);
  assert.equal(recruitmentJobStatusLabel(past, now), "Vencida");
  assert.equal(isRecruitmentJobAcceptingApplications({ status: "published", closes_at: null }, now), true);
});

test("paused and draft vacancies are visible but cannot receive new applications", () => {
  for (const status of ["paused", "draft"]) {
    const job = { status, closes_at: null };
    assert.equal(isRecruitmentJobAcceptingApplications(job, now), false);
    assert.equal(isRecruitmentJobHistorical(job, now), false);
  }
});

test("vacancy closing is tenant-constrained and does not erase hiring data", async () => {
  const [actions, workspace, protectedDeletion, whatsapp] = await Promise.all([
    readFile("app/(panel)/modules/[slug]/recruitment-actions.ts", "utf8"),
    readFile("app/(panel)/modules/[slug]/recruitment-workspace.tsx", "utf8"),
    readFile("supabase/migrations/202610050015_recruitment_permanent_deletion.sql", "utf8"),
    readFile("lib/recruitment/whatsapp-service.ts", "utf8"),
  ]);
  const action = actions.split("export async function changeRecruitmentJobStatus(")[1]?.split("export async function createCandidateApplication(")[0] ?? "";
  assert.match(action, /authorizeRecruitment\(\)/);
  assert.match(action, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(action, /\.eq\("id", jobId\)/);
  assert.match(action, /\.eq\("status", job\.status\)/);
  assert.match(action, /status: nextStatus/);
  assert.doesNotMatch(action, /delete\(|removeRecruitmentDocuments|employee_profiles/);
  assert.match(actions, /!isRecruitmentJobAcceptingApplications\(job\)/);
  assert.match(workspace, /showJobHistory \? historicalJobs : currentJobs/);
  assert.match(workspace, /changeRecruitmentJobStatus/);
  assert.match(protectedDeletion, /job_has_employee/);
  assert.match(whatsapp, /status=eq\.published/);
});
