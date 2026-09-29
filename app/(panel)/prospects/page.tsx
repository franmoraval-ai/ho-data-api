import { Archive, CircleUserRound } from "lucide-react";
import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setLeadArchived } from "../leads/actions";

const stageLabels: Record<string, string> = {
  new: "Nuevo",
  qualified: "Calificado",
  follow_up: "Seguimiento",
  demo: "Demo",
  proposal: "Propuesta",
  won: "Ganado",
  lost: "Perdido",
};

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
      <section className="data-panel">
        {prospects?.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Contacto</th><th>Empresa</th><th>Necesidad</th><th>Etapa</th><th>Seguimiento</th><th><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                {prospects.map((prospect) => (
                  <tr key={prospect.id}>
                    <td><div className="table-identity"><CircleUserRound aria-hidden="true" size={18} /><strong>{prospect.contact_person ?? "Sin nombre"}</strong></div></td>
                    <td>{prospect.business_name ?? "No indicada"}</td>
                    <td className="table-summary">{prospect.need_summary ?? "Sin resumen"}</td>
                    <td><span className={`stage-badge stage-${prospect.stage ?? "new"}`}>{stageLabels[prospect.stage ?? "new"] ?? prospect.stage}</span></td>
                    <td>{prospect.human_followup ? "Requerido" : "Automático"}</td>
                    <td><form action={setLeadArchived}><input name="lead_id" type="hidden" value={prospect.id} /><input name="archived" type="hidden" value="true" /><button className="icon-action danger" title="Archivar prospecto" type="submit"><Archive aria-hidden="true" size={16} /><span className="sr-only">Archivar prospecto</span></button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><CircleUserRound aria-hidden="true" size={28} /><h2>No hay prospectos</h2><p>Los nuevos leads comerciales aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}