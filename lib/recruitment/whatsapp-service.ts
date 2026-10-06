import {
  getRecruitmentWhatsAppTransition,
  type RecruitmentWhatsAppJob,
  type RecruitmentWhatsAppSession,
} from "@/lib/recruitment/whatsapp-intake";

type IntakeArgs = {
  companyId: string;
  contactId: string;
  conversationId: string;
  incomingText: string;
  phone: string;
  headers: Record<string, string>;
  supabaseUrl: string;
};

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
      `&select=id,title,department,location&order=created_at.asc`,
    { headers: args.headers }
  );
  if (!jobsResponse.ok) throw new Error("Recruitment jobs lookup failed");
  const jobs = await jobsResponse.json() as RecruitmentWhatsAppJob[];

  const sessionResponse = await fetch(
    `${args.supabaseUrl}/rest/v1/recruitment_whatsapp_sessions` +
      `?company_id=eq.${encodeURIComponent(args.companyId)}` +
      `&conversation_id=eq.${encodeURIComponent(args.conversationId)}` +
      `&select=step,selected_job_id,data&limit=1`,
    { headers: args.headers }
  );
  if (!sessionResponse.ok) throw new Error("Recruitment session lookup failed");
  const sessions = await sessionResponse.json() as RecruitmentWhatsAppSession[];
  let session: RecruitmentWhatsAppSession | null = sessions[0] ?? null;
  if (
    session?.selected_job_id &&
    session.step !== "complete" &&
    !jobs.some((job) => job.id === session?.selected_job_id)
  ) {
    session = null;
  }

  const transition = getRecruitmentWhatsAppTransition({
    jobs,
    message: args.incomingText,
    session,
  });

  let applicationId: string | null = null;
  if (transition.complete) {
    if (!transition.selectedJobId || !transition.data.first_name) {
      throw new Error("Recruitment intake is incomplete");
    }
    const applicationResponse = await fetch(
      `${args.supabaseUrl}/rest/v1/rpc/create_recruitment_whatsapp_application`,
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
          target_experience_summary: transition.data.experience_summary,
          target_availability: transition.data.availability,
        }),
      }
    );
    if (!applicationResponse.ok) {
      throw new Error(`Recruitment application creation failed: ${await applicationResponse.text()}`);
    }
    applicationId = await applicationResponse.json() as string;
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

  return { handled: true, replyText: transition.replyText };
}