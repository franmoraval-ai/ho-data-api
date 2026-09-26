import { CircleUserRound } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const stageLabels: Record<string, string> = {
  new: "Nuevo",
  qualified: "Calificado",
  follow_up: "Seguimiento",
  demo: "Demo",
  proposal: "Propuesta",
  won: "Ganado",
  lost: "Perdido",
};

export default async function LeadsPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: leads } = await supabase
    .from("leads")
    .select(
      "id, business_name, contact_person, need_summary, stage, human_followup, updated_at"
    )
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(50);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">CRM</p>
          <h1>Leads</h1>
          <p>Oportunidades comerciales de {membership.companyName}.</p>
        </div>
        <span className="record-count">{leads?.length ?? 0} registros</span>
      </header>

      <section className="data-panel">
        {leads?.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Contacto</th>
                  <th>Empresa</th>
                  <th>Necesidad</th>
                  <th>Etapa</th>
                  <th>Seguimiento</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <div className="table-identity">
                        <CircleUserRound aria-hidden="true" size={18} />
                        <strong>{lead.contact_person ?? "Sin nombre"}</strong>
                      </div>
                    </td>
                    <td>{lead.business_name ?? "No indicada"}</td>
                    <td className="table-summary">
                      {lead.need_summary ?? "Sin resumen"}
                    </td>
                    <td>
                      <span className={`stage-badge stage-${lead.stage ?? "new"}`}>
                        {stageLabels[lead.stage ?? "new"] ?? lead.stage}
                      </span>
                    </td>
                    <td>{lead.human_followup ? "Requerido" : "Automático"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <CircleUserRound aria-hidden="true" size={28} />
            <h2>No hay leads todavía</h2>
            <p>Las oportunidades calificadas aparecerán aquí.</p>
          </div>
        )}
      </section>
    </div>
  );
}
