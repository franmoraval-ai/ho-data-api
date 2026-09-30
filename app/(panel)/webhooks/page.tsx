import { AlertTriangle, CheckCheck, CheckCircle2, Clock3, Eye, RefreshCw, Send } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

import { retryWebhookEvent } from "./actions";

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  processing: "Procesando",
  processed: "Procesado",
  failed: "Fallido",
  dead: "Agotado",
};

const deliveryStatusLabels: Record<string, string> = {
  sent: "Enviado",
  delivered: "Entregado",
  read: "Leído",
  failed: "Fallido",
};

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("es", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Sin procesar";
}

function firstRelation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export default async function WebhooksPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClientPortfolio(membership.role, membership.isInternal)) {
    redirect("/dashboard");
  }

  const admin = createAdminClient();
  const [inboxResult, deliveryResult] = await Promise.all([
    admin
      .from("webhook_events")
      .select(
        "id, event_key, status, attempts, last_error, created_at, updated_at, processed_at"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("whatsapp_delivery_events")
      .select(
        "id, whatsapp_message_id, status, status_at, error_code, error_message, companies(name), whatsapp_numbers(label)"
      )
      .order("status_at", { ascending: false })
      .limit(100),
  ]);

  const { data: events, error } = inboxResult;

  if (error) {
    console.error("Webhook operations lookup failed", {
      code: error.code,
      message: error.message,
    });
  }

  if (deliveryResult.error) {
    console.error("WhatsApp delivery lookup failed", {
      code: deliveryResult.error.code,
      message: deliveryResult.error.message,
    });
  }

  const records = events ?? [];
  const processed = records.filter((event) => event.status === "processed").length;
  const pending = records.filter((event) =>
    ["pending", "processing"].includes(event.status)
  ).length;
  const failed = records.filter((event) =>
    ["failed", "dead"].includes(event.status)
  ).length;
  const deliveries = deliveryResult.data ?? [];
  const deliveryCounts = Object.fromEntries(
    ["sent", "delivered", "read", "failed"].map((status) => [
      status,
      deliveries.filter((event) => event.status === status).length,
    ])
  );

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Operación de integraciones</p>
          <h1>Webhooks</h1>
          <p>Estado y reintentos del inbox durable de WhatsApp.</p>
        </div>
        <span className="record-count">{records.length} eventos recientes</span>
      </header>

      <section className="webhook-summary" aria-label="Resumen de webhooks">
        <article><CheckCircle2 aria-hidden="true" /><span>Procesados</span><strong>{processed}</strong></article>
        <article><Clock3 aria-hidden="true" /><span>En cola</span><strong>{pending}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Con error</span><strong>{failed}</strong></article>
      </section>

      <div className="section-heading">
        <div><p className="eyebrow">Canales operativos</p><h2>Entregas de WhatsApp</h2></div>
      </div>

      <section className="webhook-summary delivery-summary" aria-label="Resumen de entregas">
        <article><Send aria-hidden="true" /><span>Enviados</span><strong>{deliveryCounts.sent}</strong></article>
        <article><CheckCheck aria-hidden="true" /><span>Entregados</span><strong>{deliveryCounts.delivered}</strong></article>
        <article><Eye aria-hidden="true" /><span>Leídos</span><strong>{deliveryCounts.read}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Fallidos</span><strong>{deliveryCounts.failed}</strong></article>
      </section>

      <section className="data-panel">
        {deliveries.length ? (
          <div className="table-scroll">
            <table className="data-table webhook-table">
              <thead>
                <tr><th>Cliente</th><th>Número</th><th>Mensaje</th><th>Entrega</th><th>Actualizado</th><th>Error</th></tr>
              </thead>
              <tbody>
                {deliveries.map((delivery) => (
                  <tr key={delivery.id}>
                    <td>{firstRelation(delivery.companies)?.name ?? "Sin cliente"}</td>
                    <td>{firstRelation(delivery.whatsapp_numbers)?.label ?? "Sin etiqueta"}</td>
                    <td><code>{delivery.whatsapp_message_id.slice(-16)}</code></td>
                    <td><span className={`status-dot delivery-${delivery.status}`}>{deliveryStatusLabels[delivery.status] ?? delivery.status}</span></td>
                    <td><time dateTime={delivery.status_at}>{formatDate(delivery.status_at)}</time></td>
                    <td className="webhook-error">{delivery.error_code ? `${delivery.error_code}: ${delivery.error_message ?? "Error de Meta"}` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><CheckCircle2 aria-hidden="true" size={28} /><h2>Sin entregas registradas</h2><p>Los estados enviados por Meta aparecerán aquí.</p></div>
        )}
      </section>

      <section className="data-panel">
        {records.length ? (
          <div className="table-scroll">
            <table className="data-table webhook-table">
              <thead>
                <tr><th>Evento</th><th>Estado</th><th>Intentos</th><th>Última actividad</th><th>Error</th><th><span className="sr-only">Acciones</span></th></tr>
              </thead>
              <tbody>
                {records.map((event) => (
                  <tr key={event.id}>
                    <td><code>{event.event_key.replace(/^whatsapp:/, "")}</code></td>
                    <td><span className={`status-dot webhook-${event.status}`}>{statusLabels[event.status] ?? event.status}</span></td>
                    <td>{event.attempts}</td>
                    <td><time dateTime={event.updated_at}>{formatDate(event.processed_at ?? event.updated_at)}</time></td>
                    <td className="webhook-error">{event.last_error ?? "-"}</td>
                    <td>
                      {["failed", "dead"].includes(event.status) ? (
                        <form action={retryWebhookEvent}>
                          <input name="event_id" type="hidden" value={event.id} />
                          <button className="table-action-button" type="submit"><RefreshCw aria-hidden="true" size={15} />Reintentar</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><RefreshCw aria-hidden="true" size={28} /><h2>No hay eventos</h2><p>Los webhooks recibidos aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}