import { AlertTriangle, CheckCircle2, Clock3, RefreshCw } from "lucide-react";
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

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("es", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Sin procesar";
}

export default async function WebhooksPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClientPortfolio(membership.role, membership.isInternal)) {
    redirect("/dashboard");
  }

  const admin = createAdminClient();
  const { data: events, error } = await admin
    .from("webhook_events")
    .select(
      "id, event_key, status, attempts, last_error, created_at, updated_at, processed_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Webhook operations lookup failed", {
      code: error.code,
      message: error.message,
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