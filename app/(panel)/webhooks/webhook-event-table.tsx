"use client";

import { RefreshCw, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { retryWebhookEvent } from "./actions";

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  processing: "Procesando",
  processed: "Procesado",
  failed: "Fallido",
  dead: "Agotado",
};

export type WebhookEventItem = {
  id: string;
  event_key: string;
  status: string;
  attempts: number;
  last_error: string | null;
  updated_at: string;
  processed_at: string | null;
  number_label?: string;
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Sin procesar";
}

export function WebhookEventTable({ events }: { events: WebhookEventItem[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const visibleEvents = events.filter((event) => {
    if (statusFilter === "attention" && !["failed", "dead"].includes(event.status)) return false;
    if (statusFilter === "queue" && !["pending", "processing"].includes(event.status)) return false;
    if (statusFilter === "processed" && event.status !== "processed") return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${event.event_key} ${event.number_label ?? ""} ${event.last_error ?? ""}`).includes(deferredQuery);
  });
  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
  };

  return (
    <>
      <div className="section-heading"><div><p className="eyebrow">Recuperación</p><h2>Eventos del bot</h2></div></div>
      <div className="webhook-toolbar">
        <label className="pipeline-search"><Search aria-hidden="true" size={17} /><span className="sr-only">Buscar eventos webhook</span><input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar evento o error" type="search" value={query} />{query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}</label>
        <label className="notification-status-filter"><span>Estado</span><select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="all">Todos</option><option value="attention">Con error</option><option value="queue">En cola</option><option value="processed">Procesados</option></select></label>
        <span aria-live="polite" className="record-count">{visibleEvents.length} visibles</span>
      </div>
      <section className="data-panel">
        {visibleEvents.length ? <div className="table-scroll"><table className="data-table webhook-table"><thead><tr><th>Número</th><th>Evento</th><th>Estado</th><th>Intentos</th><th>Última actividad</th><th>Error</th><th><span className="sr-only">Acciones</span></th></tr></thead><tbody>{visibleEvents.map((event) => <tr key={event.id}><td>{event.number_label ?? "Sin identificar"}</td><td><code>{event.event_key.replace(/^whatsapp:/, "")}</code></td><td><span className={`status-dot webhook-${event.status}`}>{statusLabels[event.status] ?? event.status}</span></td><td>{event.attempts}</td><td><time dateTime={event.updated_at}>{formatDate(event.processed_at ?? event.updated_at)}</time></td><td className="webhook-error">{event.last_error ?? "-"}</td><td>{["failed", "dead"].includes(event.status) ? <form action={retryWebhookEvent}><input name="event_id" type="hidden" value={event.id} /><button className="table-action-button" type="submit"><RefreshCw aria-hidden="true" size={15} />Reintentar</button></form> : null}</td></tr>)}</tbody></table></div> : <div className="empty-state"><RefreshCw aria-hidden="true" size={28} /><h2>{query || statusFilter !== "all" ? "No hay coincidencias" : "No hay eventos"}</h2><p>{query || statusFilter !== "all" ? "Prueba con otra búsqueda o estado." : "Los eventos de los números seleccionados aparecerán aquí."}</p>{query || statusFilter !== "all" ? <button className="archive-toggle" onClick={clearFilters} type="button">Limpiar filtros</button> : null}</div>}
      </section>
    </>
  );
}
