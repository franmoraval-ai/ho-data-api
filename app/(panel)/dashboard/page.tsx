import {
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  Building2,
  MessageSquareText,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { ModuleIcon } from "@/components/module-icon";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";
import { canManageUsers } from "@/lib/permissions";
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

  if (!membership.isInternal) {
    const canManageAssistant = canManageUsers(membership.role);
    const supabase = await createClient();
    const [modules, assistantsResult, numbersResult] = await Promise.all([
      getCompanyDashboardModules(membership.companyId),
      canManageAssistant
        ? supabase
            .from("assistants")
            .select("id, name, active, created_at")
            .eq("company_id", membership.companyId)
            .order("created_at")
        : Promise.resolve({ data: [] }),
      canManageAssistant
        ? supabase
            .from("whatsapp_numbers")
            .select("label, assistant_id")
            .eq("company_id", membership.companyId)
            .eq("mode", "commercial")
            .eq("active", true)
        : Promise.resolve({ data: [] }),
    ]);

    const assignedNumber = numbersResult.data?.find((number) => number.assistant_id);
    const assistant =
      assistantsResult.data?.find(
        (candidate) => candidate.id === assignedNumber?.assistant_id
      ) ?? assistantsResult.data?.[0] ?? null;
    const assistantStatus = !numbersResult.data?.length
      ? "Sin número conectado"
      : !assistant
        ? "Sin configurar"
        : assistant.active
          ? "Bot encendido"
          : "Bot apagado";

    return (
      <div className="page-stack">
        <header className="page-header">
          <div>
            <p className="eyebrow">Espacio de trabajo</p>
            <h1>{membership.companyName}</h1>
            <p>Accesos y herramientas activas para tu operación.</p>
          </div>
          <span className="live-status"><span aria-hidden="true" />Operación activa</span>
        </header>

        {canManageAssistant ? (
          <section className="client-bot-card" aria-label="Control del bot de WhatsApp">
            <span className="client-bot-icon"><Bot aria-hidden="true" size={25} /></span>
            <div className="client-bot-copy">
              <p className="eyebrow">Automatización de WhatsApp</p>
              <h2>Centro de comando del bot</h2>
              <p>
                Enciende o apaga el asistente y modifica sus instrucciones,
                mensajes y número asignado.
              </p>
            </div>
            <div className="client-bot-state">
              <span className={assistant?.active ? "status-pill success" : "status-pill"}>
                {assistantStatus}
              </span>
              {assignedNumber?.label ? <small>{assignedNumber.label}</small> : null}
            </div>
            <Link className="button primary" href="/settings/assistant">
              Administrar bot
              <ArrowUpRight aria-hidden="true" size={17} />
            </Link>
          </section>
        ) : null}

        {modules.length ? (
          <section className="module-access-grid" aria-label="Módulos activos">
            {modules.map((module) => (
              <Link className="module-access-card" href={module.route} key={module.id}>
                <span className="metric-icon"><ModuleIcon name={module.icon} size={21} /></span>
                <span>
                  <strong>{module.name}</strong>
                  <small>{module.description}</small>
                </span>
                <ArrowUpRight aria-hidden="true" size={18} />
              </Link>
            ))}
          </section>
        ) : (
          <section className="data-panel empty-state">
            <Sparkles aria-hidden="true" size={28} />
            <h2>Dashboard en configuración</h2>
            <p>Tu administrador habilitará aquí los módulos contratados.</p>
          </section>
        )}
      </div>
    );
  }

  const supabase = await createClient();
  const [leadsResult, conversationsResult, pipelineResult, clientsResult, assistantsResult, numbersResult] =
    await Promise.all([
      supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("company_id", membership.companyId)
        .is("archived_at", null),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("company_id", membership.companyId)
        .eq("is_active", true),
      supabase
        .from("leads")
        .select("stage")
        .eq("company_id", membership.companyId)
        .is("archived_at", null),
      supabase
        .from("companies")
        .select("id", { count: "exact", head: true })
        .eq("is_internal", false)
        .eq("lifecycle", "customer"),
      supabase
        .from("assistants")
        .select("id, active, created_at")
        .eq("company_id", membership.companyId)
        .order("created_at"),
      supabase
        .from("whatsapp_numbers")
        .select("label, assistant_id")
        .eq("company_id", membership.companyId)
        .eq("mode", "commercial")
        .eq("active", true),
    ]);

  const commercialNumber = numbersResult.data?.find((number) => number.assistant_id);
  const commercialAssistant =
    assistantsResult.data?.find(
      (candidate) => candidate.id === commercialNumber?.assistant_id
    ) ?? assistantsResult.data?.[0] ?? null;
  const commercialAssistantStatus = !numbersResult.data?.length
    ? "Sin número conectado"
    : !commercialAssistant
      ? "Sin configurar"
      : commercialAssistant.active
        ? "Bot encendido"
        : "Bot apagado";

  const pipeline = stages.map((stage) => ({
    ...stage,
    count:
      pipelineResult.data?.filter((lead) => lead.stage === stage.key).length ??
      0,
  }));
  const maximumStageCount = Math.max(...pipeline.map((stage) => stage.count), 1);

  const metrics = [
    { label: "Prospectos", value: leadsResult.count ?? 0, icon: BriefcaseBusiness, href: "/prospects" },
    { label: "Clientes activos", value: clientsResult.count ?? 0, icon: Building2, href: "/clients" },
    { label: "Conversaciones activas", value: conversationsResult.count ?? 0, icon: MessageSquareText, href: "/conversations" },
  ];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Panel interno</p>
          <h1>{membership.companyName}</h1>
          <p>Prospectos y clientes activos en un solo lugar.</p>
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
            <Link href="/prospects">Ver prospectos</Link>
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
          <h2>{commercialAssistantStatus}</h2>
          <p>
            Administra el bot que recibe y atiende a los futuros clientes de {membership.companyName}.
          </p>
          {commercialNumber?.label ? <small>{commercialNumber.label}</small> : null}
          {canManageUsers(membership.role) ? <Link href="/settings/assistant">
            Administrar bot
            <ArrowUpRight aria-hidden="true" size={17} />
          </Link> : <Link href="/conversations">
            Abrir conversaciones
            <ArrowUpRight aria-hidden="true" size={17} />
          </Link>}
        </div>
      </section>
    </div>
  );
}
