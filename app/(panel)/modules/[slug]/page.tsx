import { AlertTriangle, CheckCheck, ClipboardList, Eye, FileCheck2, MessageCircleMore, MessagesSquare, Send, Trophy, UserRoundSearch, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";

import { ModuleIcon } from "@/components/module-icon";
import { StatCard } from "@/components/stat-card";
import { getCurrentMembership } from "@/lib/auth";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";
import { getConfiguredWidgetKeys } from "@/lib/module-analytics";
import { canManageHr } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { HrWorkspace, type HrEvaluation, type HrPerson, type HrRequest } from "./hr-workspace";

export default async function ConfiguredModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (membership.isInternal) redirect("/dashboard");

  const { slug } = await params;
  const route = `/modules/${slug}`;
  const modules = await getCompanyDashboardModules(membership.companyId);
  const dashboardModule = modules.find((item) => item.route === route);

  if (!dashboardModule) redirect("/dashboard");

  if (dashboardModule.slug === "rrhh") {
    return <HrModule canManage={canManageHr(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "analitica") {
    return <AnalyticsModule companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "entregas-whatsapp") {
    return <WhatsAppDeliveriesModule companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div>
          <p className="eyebrow">Módulo activo</p>
          <h1>{dashboardModule.name}</h1>
          <p>{dashboardModule.description}</p>
        </div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="content-panel module-workspace">
        <div className="empty-state">
          <ModuleIcon name={dashboardModule.icon} size={30} />
          <h2>{dashboardModule.name}</h2>
          <p>La operación de este módulo está lista para recibir sus widgets y métricas.</p>
        </div>
      </section>
    </div>
  );
}

async function HrModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string; config: Record<string, unknown> };
}) {
  const supabase = await createClient();
  const [employees, candidates, openRequests, activeEvaluations, peopleRows, requestRows, evaluationRows] = await Promise.all([
    supabase.from("hr_people").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("person_type", "employee").eq("status", "active"),
    supabase.from("hr_people").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("person_type", "candidate").not("status", "in", "(rejected,archived)"),
    supabase.from("hr_requests").select("id", { count: "exact", head: true }).eq("company_id", companyId).in("status", ["pending", "in_review"]),
    supabase.from("hr_evaluations").select("id", { count: "exact", head: true }).eq("company_id", companyId).in("status", ["in_progress", "completed"]),
    supabase.from("hr_people").select("id, full_name, person_type, position, department, status").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
    supabase.from("hr_requests").select("id, title, request_type, status, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
    supabase.from("hr_evaluations").select("id, name, status, human_review_status, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
  ]);
  const availableMetrics = {
    active_employees: { icon: UsersRound, label: "Colaboradores activos", value: employees.count ?? 0 },
    open_candidates: { icon: UserRoundSearch, label: "Candidatos abiertos", value: candidates.count ?? 0 },
    pending_requests: { icon: ClipboardList, label: "Solicitudes pendientes", value: openRequests.count ?? 0 },
    active_evaluations: { icon: FileCheck2, label: "Evaluaciones activas", value: activeEvaluations.count ?? 0, detail: "Requieren revisión humana" },
  };
  const metricKeys = getConfiguredWidgetKeys("rrhh", dashboardModule.config);

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Módulo activo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="metric-grid client-metrics" aria-label="Métricas RRHH">
        {metricKeys.map((key) => {
          const metric = availableMetrics[key as keyof typeof availableMetrics];
          return metric ? <StatCard key={key} {...metric} /> : null;
        })}
      </section>
      {canManage ? (
        <HrWorkspace
          evaluations={(evaluationRows.data ?? []) as HrEvaluation[]}
          people={(peopleRows.data ?? []) as HrPerson[]}
          requests={(requestRows.data ?? []) as HrRequest[]}
        />
      ) : (
        <section className="content-panel module-workspace"><div className="empty-state"><ModuleIcon name={dashboardModule.icon} size={30} /><h2>Acceso de consulta</h2><p>Las métricas están disponibles; un gestor de RRHH administra los registros operativos.</p></div></section>
      )}
    </div>
  );
}

async function AnalyticsModule({
  companyId,
  dashboardModule,
}: {
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string; config: Record<string, unknown> };
}) {
  const supabase = await createClient();
  const [conversations, messages, openLeads, wonLeads] = await Promise.all([
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("company_id", companyId).not("stage", "in", "(won,lost)"),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("stage", "won"),
  ]);
  const availableMetrics = {
    total_conversations: { icon: MessagesSquare, label: "Conversaciones", value: conversations.count ?? 0 },
    total_messages: { icon: MessageCircleMore, label: "Mensajes", value: messages.count ?? 0 },
    open_leads: { icon: UserRoundSearch, label: "Oportunidades abiertas", value: openLeads.count ?? 0 },
    won_leads: { icon: Trophy, label: "Oportunidades ganadas", value: wonLeads.count ?? 0 },
  };
  const metricKeys = getConfiguredWidgetKeys("analitica", dashboardModule.config);

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Módulo activo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      {metricKeys.length ? (
        <section className="metric-grid client-metrics" aria-label="Métricas configuradas">
          {metricKeys.map((key) => {
            const metric = availableMetrics[key as keyof typeof availableMetrics];
            return metric ? <StatCard key={key} {...metric} /> : null;
          })}
        </section>
      ) : (
        <section className="content-panel module-workspace"><div className="empty-state"><ModuleIcon name={dashboardModule.icon} size={30} /><h2>Sin widgets configurados</h2><p>El equipo HO Data puede habilitar métricas desde la ficha 360 del cliente.</p></div></section>
      )}
    </div>
  );
}

function formatDeliveryDate(value: string) {
  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function firstRelation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

async function WhatsAppDeliveriesModule({
  companyId,
  dashboardModule,
}: {
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const [deliveryResult, notificationResult] = await Promise.all([
    supabase
      .from("whatsapp_delivery_events")
      .select("id, whatsapp_message_id, status, status_at, error_code, error_message, whatsapp_numbers(label)")
      .eq("company_id", companyId)
      .order("status_at", { ascending: false })
      .limit(100),
    supabase
      .from("whatsapp_operational_notifications")
      .select("id, whatsapp_message_id, message_text, supervisor_name, recipient_name, recipient_phone, site, category, priority, sent_at, whatsapp_numbers(label)")
      .eq("company_id", companyId)
      .order("sent_at", { ascending: false })
      .limit(100),
  ]);
  const deliveries = deliveryResult.data ?? [];
  const notifications = notificationResult.data ?? [];
  const deliveriesByMessage = new Map(
    deliveries.map((delivery) => [delivery.whatsapp_message_id, delivery])
  );
  const notificationMessageIds = new Set(
    notifications.map((notification) => notification.whatsapp_message_id)
  );
  const records = [
    ...notifications.map((notification) => ({
      id: notification.id,
      whatsapp_message_id: notification.whatsapp_message_id,
      detail: notification,
      delivery: deliveriesByMessage.get(notification.whatsapp_message_id) ?? null,
    })),
    ...deliveries
      .filter((delivery) => !notificationMessageIds.has(delivery.whatsapp_message_id))
      .map((delivery) => ({
        id: delivery.id,
        whatsapp_message_id: delivery.whatsapp_message_id,
        detail: null,
        delivery,
      })),
  ]
    .sort((first, second) => {
      const firstDate = first.detail?.sent_at ?? first.delivery?.status_at ?? "";
      const secondDate = second.detail?.sent_at ?? second.delivery?.status_at ?? "";
      return secondDate.localeCompare(firstDate);
    })
    .slice(0, 100);
  const counts = Object.fromEntries(
    ["sent", "delivered", "read", "failed"].map((status) => [
      status,
      deliveries.filter((delivery) => delivery.status === status).length,
    ])
  );
  const labels: Record<string, string> = {
    pending: "Pendiente",
    sent: "Enviado",
    delivered: "Entregado",
    read: "Leído",
    failed: "Fallido",
  };

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Canal operativo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="webhook-summary delivery-summary" aria-label="Resumen de entregas">
        <article><Send aria-hidden="true" /><span>Enviados</span><strong>{counts.sent}</strong></article>
        <article><CheckCheck aria-hidden="true" /><span>Entregados</span><strong>{counts.delivered}</strong></article>
        <article><Eye aria-hidden="true" /><span>Leídos</span><strong>{counts.read}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Fallidos</span><strong>{counts.failed}</strong></article>
      </section>
      <section className="data-panel">
        {records.length ? (
          <div className="table-scroll">
            <table className="data-table webhook-table notification-table">
              <thead><tr><th>Aviso</th><th>Supervisor</th><th>Destino</th><th>Sitio</th><th>Entrega</th><th>Enviado</th><th>Error</th></tr></thead>
              <tbody>
                {records.map((record) => {
                  const status = record.delivery?.status ?? "pending";
                  const numberLabel = firstRelation(
                    record.detail?.whatsapp_numbers ?? record.delivery?.whatsapp_numbers
                  )?.label;

                  return (
                    <tr key={record.id}>
                      <td className="notification-message-cell">
                        <div className="notification-meta">
                          {record.detail?.category ? <span>{record.detail.category}</span> : null}
                          {record.detail ? <span className={`priority-badge priority-${record.detail.priority}`}>{record.detail.priority}</span> : null}
                        </div>
                        <p className="notification-message">{record.detail?.message_text ?? "Detalle no registrado"}</p>
                        <code title={record.whatsapp_message_id}>{record.whatsapp_message_id.slice(-16)}</code>
                      </td>
                      <td>{record.detail?.supervisor_name ?? "-"}</td>
                      <td>
                        <strong className="notification-secondary">{record.detail?.recipient_name ?? "-"}</strong>
                        {record.detail?.recipient_phone ? <span className="notification-secondary">{record.detail.recipient_phone}</span> : null}
                      </td>
                      <td>
                        <strong className="notification-secondary">{record.detail?.site ?? "-"}</strong>
                        <span className="notification-secondary">{numberLabel ?? "Sin etiqueta"}</span>
                      </td>
                      <td><span className={`status-dot delivery-${status}`}>{labels[status] ?? status}</span></td>
                      <td>{record.detail?.sent_at ? <time dateTime={record.detail.sent_at}>{formatDeliveryDate(record.detail.sent_at)}</time> : record.delivery?.status_at ? <time dateTime={record.delivery.status_at}>{formatDeliveryDate(record.delivery.status_at)}</time> : "-"}</td>
                      <td className="webhook-error">{record.delivery?.error_code ? `${record.delivery.error_code}: ${record.delivery.error_message ?? "Error de Meta"}` : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><CheckCheck aria-hidden="true" size={28} /><h2>Sin entregas registradas</h2><p>Los próximos avisos aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}