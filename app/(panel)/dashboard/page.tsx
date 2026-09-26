import {
  ArrowUpRight,
  BriefcaseBusiness,
  MessageSquareText,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const stages = [
  { key: "new", label: "Nuevos" },
  { key: "qualified", label: "Calificados" },
  { key: "follow_up", label: "Seguimiento" },
  { key: "demo", label: "Demo" },
  { key: "proposal", label: "Propuesta" },
] as const;

export default async function DashboardPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  const supabase = await createClient();
  const [leadsResult, conversationsResult, contactsResult, pipelineResult] =
    await Promise.all([
      supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("company_id", membership.companyId),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("company_id", membership.companyId)
        .eq("is_active", true),
      supabase
        .from("contacts")
        .select("id", { count: "exact", head: true })
        .eq("company_id", membership.companyId),
      supabase
        .from("leads")
        .select("stage")
        .eq("company_id", membership.companyId),
    ]);

  const pipeline = stages.map((stage) => ({
    ...stage,
    count:
      pipelineResult.data?.filter((lead) => lead.stage === stage.key).length ??
      0,
  }));
  const maximumStageCount = Math.max(...pipeline.map((stage) => stage.count), 1);

  const metrics = [
    {
      label: "Leads totales",
      value: leadsResult.count ?? 0,
      icon: BriefcaseBusiness,
      href: "/leads",
    },
    {
      label: "Conversaciones activas",
      value: conversationsResult.count ?? 0,
      icon: MessageSquareText,
      href: "/conversations",
    },
    {
      label: "Contactos",
      value: contactsResult.count ?? 0,
      icon: Users,
      href: "/contacts",
    },
  ];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Resumen operativo</p>
          <h1>{membership.companyName}</h1>
          <p>Actividad comercial y conversaciones en un solo lugar.</p>
        </div>
        <span className="live-status">
          <span aria-hidden="true" />
          Operación activa
        </span>
      </header>

      <section className="metric-grid" aria-label="Métricas principales">
        {metrics.map(({ label, value, icon: Icon, href }) => (
          <Link className="metric-card" href={href} key={label}>
            <div className="metric-icon">
              <Icon aria-hidden="true" size={21} />
            </div>
            <span>{label}</span>
            <strong>{value.toLocaleString("es")}</strong>
            <ArrowUpRight aria-hidden="true" className="metric-arrow" size={18} />
          </Link>
        ))}
      </section>

      <section className="dashboard-grid">
        <div className="content-panel pipeline-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">CRM</p>
              <h2>Pipeline actual</h2>
            </div>
            <Link href="/leads">Ver leads</Link>
          </div>

          <div className="pipeline-list">
            {pipeline.map((stage) => (
              <div className="pipeline-row" key={stage.key}>
                <span>{stage.label}</span>
                <div className="pipeline-track" aria-hidden="true">
                  <span
                    style={{
                      width: `${Math.max(
                        (stage.count / maximumStageCount) * 100,
                        stage.count ? 8 : 0
                      )}%`,
                    }}
                  />
                </div>
                <strong>{stage.count}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="content-panel ai-panel">
          <Sparkles aria-hidden="true" size={24} />
          <p className="eyebrow">Asistente comercial</p>
          <h2>WhatsApp e IA conectados</h2>
          <p>
            Las nuevas conversaciones se clasifican y distribuyen en el
            pipeline de {membership.companyName}.
          </p>
          <Link href="/conversations">
            Abrir conversaciones
            <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
        </div>
      </section>
    </div>
  );
}
