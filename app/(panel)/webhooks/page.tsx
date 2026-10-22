import { AlertTriangle, Bot, CheckCircle2, Clock3, MessageSquareWarning, Power } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

import { WebhookEventTable, type WebhookEventItem } from "./webhook-event-table";
import { OperationsLiveRefresh } from "./operations-live-refresh";
import { RetryNumberButton } from "./retry-number-button";

type AssistantRelation = { name: string; active: boolean };
type AttentionRow = { conversation_id: string; last_direction: string; wait_minutes: number };
type BotMetrics = {
  inbound_messages: number;
  outbound_messages: number;
  active_conversations: number;
  answered_conversations: number;
  average_response_seconds: number;
  completed_recruitment_sessions: number;
};

function firstRelation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "Sin actividad";
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

export default async function WebhooksPage({ searchParams }: {
  searchParams: Promise<{ company?: string; whatsapp?: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!["owner", "admin", "manager"].includes(membership.role)) redirect("/dashboard");

  const params = await searchParams;
  const admin = createAdminClient();
  const { data: companies } = membership.isInternal
    ? await admin.from("companies").select("id, name").eq("status", "active").order("name")
    : { data: [{ id: membership.companyId, name: membership.companyName }] };
  const allowedCompanies = companies ?? [];
  const selectedCompanyId = allowedCompanies.some((company) => company.id === params.company)
    ? params.company!
    : membership.isInternal ? allowedCompanies[0]?.id ?? membership.companyId : membership.companyId;

  const { data: numbers, error: numbersError } = await admin
    .from("whatsapp_numbers")
    .select("id, company_id, label, phone_number_id, active, assistant_id, response_sla_minutes, assistants(name, active)")
    .eq("company_id", selectedCompanyId)
    .order("label", { ascending: true, nullsFirst: false });
  if (numbersError) console.error("Bot operations number lookup failed", { code: numbersError.code, message: numbersError.message });

  const selectedNumberId = numbers?.some((number) => number.id === params.whatsapp)
    ? params.whatsapp!
    : numbers?.[0]?.id ?? null;
  const visibleNumbers = selectedNumberId
    ? (numbers ?? []).filter((number) => number.id === selectedNumberId)
    : numbers ?? [];
  const selectedPhoneIds = new Set(visibleNumbers.map((number) => number.phone_number_id));
  const selectedNumberIds = visibleNumbers.map((number) => number.id);

  const [eventsResult, deliveriesResult, conversationsResult, sessionsResult, metricsResult] = await Promise.all([
    admin.from("webhook_events")
      .select("id, event_key, partition_key, status, attempts, last_error, created_at, updated_at, processed_at")
      .order("created_at", { ascending: false }).limit(300),
    selectedNumberIds.length
      ? admin.from("whatsapp_delivery_events")
          .select("id, whatsapp_number_id, status, status_at, error_code, error_message")
          .in("whatsapp_number_id", selectedNumberIds).order("status_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
    selectedNumberIds.length
      ? admin.from("conversations")
          .select("id, whatsapp_number_id, contact_id, last_message_at")
          .eq("company_id", selectedCompanyId).eq("is_active", true)
          .in("whatsapp_number_id", selectedNumberIds).limit(500)
      : Promise.resolve({ data: [], error: null }),
    admin.from("recruitment_whatsapp_sessions")
      .select("id, conversation_id, step, updated_at")
      .eq("company_id", selectedCompanyId).neq("step", "complete")
      .order("updated_at", { ascending: true }).limit(100),
    selectedNumberId
      ? admin.rpc("get_bot_operational_metrics", {
          target_company_id: selectedCompanyId,
          target_whatsapp_number_id: selectedNumberId,
        })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const conversations = conversationsResult.data ?? [];
  const conversationIds = conversations.map((conversation) => conversation.id);
  const [{ data: attentionRows }, { data: contacts }] = await Promise.all([
    conversationIds.length
      ? admin.rpc("get_conversation_attention", {
          target_company_id: selectedCompanyId,
          target_conversation_ids: conversationIds,
        })
      : Promise.resolve({ data: [] }),
    conversations.length
      ? admin.from("contacts").select("id, name, phone_number").eq("company_id", selectedCompanyId)
          .in("id", conversations.map((conversation) => conversation.contact_id))
      : Promise.resolve({ data: [] }),
  ]);

  const numberByPhoneId = new Map((numbers ?? []).map((number) => [number.phone_number_id, number]));
  const eventRecords = (eventsResult.data ?? []).filter((event) => {
    const phoneNumberId = event.partition_key.split(":")[1];
    return selectedPhoneIds.has(phoneNumberId);
  }).slice(0, 100).map((event) => {
    const phoneNumberId = event.partition_key.split(":")[1];
    const number = numberByPhoneId.get(phoneNumberId);
    return { ...event, number_label: number?.label?.trim() || number?.phone_number_id || "Sin identificar" };
  });
  const attention = (attentionRows ?? []) as AttentionRow[];
  const waiting = attention.filter((row) => row.last_direction === "inbound");
  const responseSlaMinutes = visibleNumbers[0]?.response_sla_minutes ?? 30;
  const overdue = waiting.filter((row) => row.wait_minutes >= responseSlaMinutes);
  const failedEvents = eventRecords.filter((event) => ["failed", "dead"].includes(event.status));
  const failedDeliveries = (deliveriesResult.data ?? []).filter((delivery) => delivery.status === "failed");
  const conversationById = new Map(conversations.map((conversation) => [conversation.id, conversation]));
  const contactById = new Map((contacts ?? []).map((contact) => [contact.id, contact]));
  const incompleteSessions = (sessionsResult.data ?? []).filter((session) => {
    const conversation = conversationById.get(session.conversation_id);
    return Boolean(conversation);
  });
  const healthy = visibleNumbers.length > 0
    && visibleNumbers.every((number) => number.active && number.assistant_id && firstRelation<AssistantRelation>(number.assistants)?.active)
    && failedEvents.length === 0;
  const metrics = (metricsResult.data?.[0] ?? null) as BotMetrics | null;
  const answerRate = metrics?.active_conversations
    ? Math.round((metrics.answered_conversations / metrics.active_conversations) * 100)
    : 0;

  return (
    <div className="page-stack">
      <OperationsLiveRefresh />
      <header className="page-header">
        <div><p className="eyebrow">Control y recuperación</p><h1>Operación de bots</h1><p>Salud por número, conversaciones esperando respuesta y eventos recuperables.</p></div>
        <form className="conversation-number-filter" method="get">
          {membership.isInternal ? <label><span className="sr-only">Empresa</span><select defaultValue={selectedCompanyId} name="company">{allowedCompanies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label> : null}
          <label><span className="sr-only">Número de WhatsApp</span><select defaultValue={selectedNumberId ?? ""} name="whatsapp">{(numbers ?? []).map((number) => <option key={number.id} value={number.id}>{number.label?.trim() || number.phone_number_id}</option>)}</select></label>
          <button className="table-action-button" type="submit">Ver operación</button>
        </form>
      </header>

      <section className="webhook-summary bot-operations-summary" aria-label="Resumen operativo">
        <article><Power aria-hidden="true" /><span>Estado</span><strong>{healthy ? "Operando" : "Revisar"}</strong></article>
        <article><MessageSquareWarning aria-hidden="true" /><span>Sin respuesta</span><strong>{waiting.length}</strong></article>
        <article><Clock3 aria-hidden="true" /><span>Fuera de SLA ({responseSlaMinutes} min)</span><strong>{overdue.length}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Fallos</span><strong>{failedEvents.length + failedDeliveries.length}</strong></article>
      </section>

      <div className="section-heading"><div><p className="eyebrow">Últimos 7 días</p><h2>Rendimiento del bot</h2></div></div>
      <section className="webhook-summary bot-performance-summary" aria-label="Rendimiento del bot">
        <article><MessageSquareWarning aria-hidden="true" /><span>Mensajes recibidos</span><strong>{metrics?.inbound_messages ?? 0}</strong></article>
        <article><Bot aria-hidden="true" /><span>Respuestas enviadas</span><strong>{metrics?.outbound_messages ?? 0}</strong></article>
        <article><CheckCircle2 aria-hidden="true" /><span>Conversaciones atendidas</span><strong>{answerRate}%</strong></article>
        <article><Clock3 aria-hidden="true" /><span>Tiempo de respuesta</span><strong>{formatDuration(metrics?.average_response_seconds ?? 0)}</strong></article>
        <article><Power aria-hidden="true" /><span>Formularios completados</span><strong>{metrics?.completed_recruitment_sessions ?? 0}</strong></article>
      </section>

      <div className="section-heading"><div><p className="eyebrow">Canal seleccionado</p><h2>Estado del número</h2></div></div>
      <section className="data-panel">
        {visibleNumbers.length ? <div className="table-scroll"><table className="data-table webhook-table"><thead><tr><th>Número</th><th>Canal</th><th>Bot asignado</th><th>Automatización</th><th>Conversaciones</th><th>Alertas</th></tr></thead><tbody>{visibleNumbers.map((number) => {
          const assistant = firstRelation<AssistantRelation>(number.assistants);
          const numberConversations = conversations.filter((conversation) => conversation.whatsapp_number_id === number.id);
          return <tr key={number.id}><td><strong>{number.label?.trim() || "Sin etiqueta"}</strong></td><td><span className={`status-dot ${number.active ? "webhook-processed" : "webhook-dead"}`}>{number.active ? "Activo" : "Apagado"}</span></td><td>{assistant?.name ?? "Sin bot"}</td><td><span className={`status-dot ${assistant?.active && number.assistant_id ? "webhook-processed" : "webhook-dead"}`}>{assistant?.active && number.assistant_id ? "Encendida" : "Apagada"}</span></td><td>{numberConversations.length}</td><td>{failedEvents.length + failedDeliveries.length}</td></tr>;
        })}</tbody></table></div> : <div className="empty-state"><Bot aria-hidden="true" size={28} /><h2>No hay números configurados</h2><p>Asigna un número al bot para empezar a monitorearlo.</p></div>}
      </section>

      <div className="section-heading"><div><p className="eyebrow">Atención requerida</p><h2>Conversaciones y formularios</h2></div><Link className="archive-toggle" href={selectedNumberId ? `/conversations?whatsapp=${selectedNumberId}` : "/conversations"}>Abrir conversaciones</Link></div>
      <section className="data-panel">
        {waiting.length || incompleteSessions.length ? <div className="table-scroll"><table className="data-table webhook-table"><thead><tr><th>Contacto</th><th>Situación</th><th>Espera / actividad</th><th>Acción</th></tr></thead><tbody>{waiting.slice(0, 25).map((row) => {
          const conversation = conversationById.get(row.conversation_id);
          const contact = conversation ? contactById.get(conversation.contact_id) : null;
          return <tr key={`waiting-${row.conversation_id}`}><td>{contact?.name || contact?.phone_number || "Contacto"}</td><td><span className={`status-dot ${row.wait_minutes >= responseSlaMinutes ? "webhook-failed" : "webhook-pending"}`}>{row.wait_minutes >= responseSlaMinutes ? "SLA vencido" : "Esperando respuesta"}</span></td><td>{row.wait_minutes} min</td><td><Link className="table-action-button" href={`/conversations?whatsapp=${conversation?.whatsapp_number_id ?? selectedNumberId}&conversation=${row.conversation_id}`}>Revisar</Link></td></tr>;
        })}{incompleteSessions.slice(0, 25).map((session) => {
          const conversation = conversationById.get(session.conversation_id);
          const contact = conversation ? contactById.get(conversation.contact_id) : null;
          return <tr key={`session-${session.id}`}><td>{contact?.name || contact?.phone_number || "Postulante"}</td><td><span className="status-dot webhook-pending">Formulario incompleto: {session.step}</span></td><td>{formatDate(session.updated_at)}</td><td><Link className="table-action-button" href={`/conversations?whatsapp=${conversation?.whatsapp_number_id ?? selectedNumberId}&conversation=${session.conversation_id}`}>Continuar</Link></td></tr>;
        })}</tbody></table></div> : <div className="empty-state"><CheckCircle2 aria-hidden="true" size={28} /><h2>Sin pendientes críticos</h2><p>No hay conversaciones esperando ni formularios pausados en este número.</p></div>}
      </section>

      <div className="section-heading"><div><p className="eyebrow">Recuperación automática</p><h2>Control de errores</h2></div>{selectedNumberId ? <RetryNumberButton count={failedEvents.length} whatsappNumberId={selectedNumberId} /> : null}</div>
      <WebhookEventTable events={eventRecords as WebhookEventItem[]} />
    </div>
  );
}
