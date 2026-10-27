export type RecruitmentJobLifecycle = {
  status: string;
  closes_at: string | null;
};

export function isRecruitmentJobAcceptingApplications(
  job: RecruitmentJobLifecycle,
  now = Date.now()
): boolean {
  if (job.status !== "published") return false;
  if (!job.closes_at) return true;
  const deadline = Date.parse(job.closes_at);
  return Number.isFinite(deadline) && deadline >= now;
}

export function isRecruitmentJobHistorical(
  job: RecruitmentJobLifecycle,
  now = Date.now()
): boolean {
  return job.status === "closed" ||
    (job.status === "published" && !isRecruitmentJobAcceptingApplications(job, now));
}

export function recruitmentJobStatusLabel(
  job: RecruitmentJobLifecycle,
  now = Date.now()
): string {
  if (job.status === "closed") return "Cerrada";
  if (job.status === "published" && !isRecruitmentJobAcceptingApplications(job, now)) return "Vencida";
  if (job.status === "published") return "Publicada";
  if (job.status === "paused") return "Pausada";
  if (job.status === "draft") return "Borrador";
  return job.status;
}
