import { Archive, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";
import { PipelineBoard, type PipelineLead } from "./pipeline-board";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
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

  const showArchived = (await searchParams).archived === "true";

  const supabase = await createClient();
  let leadsQuery = supabase
    .from("leads")
    .select(
      "id, business_name, contact_person, need_summary, current_system, company_size, interest, stage, qualified, human_followup, updated_at"
    )
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(200);
  leadsQuery = showArchived
    ? leadsQuery.not("archived_at", "is", null)
    : leadsQuery.is("archived_at", null);
  const { data: leads } = await leadsQuery;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">CRM</p>
          <h1>{showArchived ? "Oportunidades archivadas" : "Pipeline"}</h1>
          <p>{showArchived ? "Registros fuera de la operación activa que pueden restaurarse." : `Oportunidades comerciales de ${membership.companyName} por etapa.`}</p>
        </div>
        <div className="page-header-actions">
          <span className="record-count">{leads?.length ?? 0} registros</span>
          <Link className="archive-toggle" href={showArchived ? "/leads" : "/leads?archived=true"}>{showArchived ? <ArrowLeft aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}{showArchived ? "Volver al pipeline" : "Ver archivadas"}</Link>
        </div>
      </header>
      <PipelineBoard
        archived={showArchived}
        leads={(leads ?? []) as PipelineLead[]}
        referenceDate={new Date().toISOString()}
      />
    </div>
  );
}
