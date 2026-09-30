import { Building2, ChartNoAxesCombined, MessageSquareText, Target, TrendingUp, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";

import { StatCard } from "@/components/stat-card";
import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const stages = [
  { key: "new", label: "Nuevos" },
  { key: "qualified", label: "Calificados" },
  { key: "follow_up", label: "Seguimiento" },
  { key: "demo", label: "Demos" },
  { key: "proposal", label: "Propuestas" },
  { key: "won", label: "Ganados" },
  { key: "lost", label: "Perdidos" },
] as const;

export default async function AnalyticsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.isInternal) redirect("/dashboard");

  const supabase = await createClient();
  const [leadsResult, conversationsResult, clientsResult, recentResult] = await Promise.all([
    supabase.from("leads").select("stage").eq("company_id", membership.companyId).is("archived_at", null),
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("company_id", membership.companyId),
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("is_internal", false).in("lifecycle", ["customer", "paused"]),
    supabase.from("leads").select("id, business_name, contact_person, stage, updated_at").eq("company_id", membership.companyId).is("archived_at", null).order("updated_at", { ascending: false }).limit(6),
  ]);

  const leads = leadsResult.data ?? [];
  const stageMetrics = stages.map((stage) => ({
    ...stage,
    count: leads.filter((lead) => lead.stage === stage.key).length,
  }));
  const won = stageMetrics.find((stage) => stage.key === "won")?.count ?? 0;
  const conversion = leads.length ? `${((won / leads.length) * 100).toFixed(1)}%` : "0%";
  const maximum = Math.max(...stageMetrics.map((stage) => stage.count), 1);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Rendimiento comercial</p><h1>Analítica</h1><p>Indicadores reales del negocio de HO Data.</p></div>
        <span className="live-status"><span aria-hidden="true" />Datos actualizados</span>
      </header>

      <section className="analytics-metric-grid" aria-label="Indicadores principales">
        <StatCard icon={UsersRound} label="Leads totales" value={leads.length} />
        <StatCard icon={Target} label="Ganados" value={won} />
        <StatCard icon={TrendingUp} label="Conversión" value={conversion} detail="Ganados sobre leads totales" />
        <StatCard icon={Building2} label="Clientes activos" value={clientsResult.count ?? 0} />
        <StatCard icon={MessageSquareText} label="Conversaciones" value={conversationsResult.count ?? 0} />
      </section>

      <section className="analytics-layout">
        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Pipeline</p><h2>Distribución por etapa</h2></div><ChartNoAxesCombined aria-hidden="true" size={22} /></div>
          <div className="analytics-stage-list">
            {stageMetrics.map((stage) => (
              <div key={stage.key}>
                <span>{stage.label}</span>
                <div><i style={{ width: `${(stage.count / maximum) * 100}%` }} /></div>
                <strong>{stage.count}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Actividad</p><h2>Actualizaciones recientes</h2></div></div>
          <div className="analytics-activity">
            {recentResult.data?.length ? recentResult.data.map((lead) => (
              <article key={lead.id}>
                <span className={`stage-badge stage-${lead.stage ?? "new"}`}>{lead.stage ?? "new"}</span>
                <div><strong>{lead.business_name ?? "Empresa no indicada"}</strong><span>{lead.contact_person ?? "Contacto sin nombre"}</span></div>
                <time dateTime={lead.updated_at}>{new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(lead.updated_at))}</time>
              </article>
            )) : <div className="empty-state compact"><p>Sin actividad comercial reciente.</p></div>}
          </div>
        </div>
      </section>
    </div>
  );
}