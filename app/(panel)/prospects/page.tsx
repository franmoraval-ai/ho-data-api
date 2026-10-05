import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProspectTable, type ProspectTableItem } from "./prospect-table";

export default async function ProspectsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const supabase = await createClient();
  const { data: prospects } = await supabase
    .from("leads")
    .select("id, business_name, contact_person, need_summary, stage, human_followup, updated_at")
    .eq("company_id", membership.companyId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Desarrollo comercial</p>
          <h1>Prospectos</h1>
          <p>Oportunidades de HO Data antes de convertirse en clientes.</p>
        </div>
        <span className="record-count">{prospects?.length ?? 0} prospectos</span>
      </header>
      <ProspectTable prospects={(prospects ?? []) as ProspectTableItem[]} />
    </div>
  );
}