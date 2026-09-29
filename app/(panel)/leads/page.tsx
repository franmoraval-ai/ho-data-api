import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";
import { PipelineBoard, type PipelineLead } from "./pipeline-board";

export default async function LeadsPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "crm"))
  ) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data: leads } = await supabase
    .from("leads")
    .select(
      "id, business_name, contact_person, need_summary, current_system, company_size, interest, stage, qualified, human_followup, updated_at"
    )
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(200);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">CRM</p>
          <h1>Pipeline</h1>
          <p>Oportunidades comerciales de {membership.companyName} por etapa.</p>
        </div>
        <span className="record-count">{leads?.length ?? 0} registros</span>
      </header>
      <PipelineBoard leads={(leads ?? []) as PipelineLead[]} />
    </div>
  );
}
