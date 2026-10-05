"use client";

import { BellRing, Mail, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { DeleteNotificationButton } from "./delete-notification-button";

export type NotificationHistoryItem = {
  id: string;
  channel: string;
  destination: string;
  status: string;
  message: string;
  sent_at: string | null;
};

const statusLabels: Record<string, string> = {
  sent: "Enviada",
  pending: "Pendiente",
  failed: "Fallida",
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function NotificationHistory({
  canDelete,
  notifications,
}: {
  canDelete: boolean;
  notifications: NotificationHistoryItem[];
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const filteredNotifications = notifications.filter((notification) => {
    if (statusFilter === "attention" && notification.status === "sent") return false;
    if (statusFilter === "sent" && notification.status !== "sent") return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${notification.destination} ${notification.message}`).includes(deferredQuery);
  });

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("all");
  };

  return (
    <>
      <div className="notification-toolbar">
        <label className="pipeline-search">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">Buscar notificaciones</span>
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar destinatario o mensaje" type="search" value={query} />
          {query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}
        </label>
        <label className="notification-status-filter">
          <span>Estado</span>
          <select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
            <option value="all">Todos</option>
            <option value="attention">Requieren atención</option>
            <option value="sent">Enviadas</option>
          </select>
        </label>
        <span aria-live="polite" className="record-count">{filteredNotifications.length} visibles</span>
      </div>

      <section className="data-panel">
        {filteredNotifications.length ? (
          <div className="notification-list">
            {filteredNotifications.map((notification) => (
              <article key={notification.id}>
                <span className="row-icon">{notification.channel === "email" ? <Mail aria-hidden="true" size={18} /> : <BellRing aria-hidden="true" size={18} />}</span>
                <div><strong>{notification.destination}</strong><p>{notification.message}</p></div>
                <span className={notification.status === "sent" ? "status-dot active" : notification.status === "failed" ? "status-dot failed" : "status-dot"}>{statusLabels[notification.status] ?? notification.status}</span>
                <time dateTime={notification.sent_at ?? undefined}>{notification.sent_at ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notification.sent_at)) : "Pendiente"}</time>
                {canDelete ? <DeleteNotificationButton notificationId={notification.id} /> : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state"><BellRing aria-hidden="true" size={28} /><h2>{query || statusFilter !== "all" ? "No hay coincidencias" : "No hay notificaciones"}</h2><p>{query || statusFilter !== "all" ? "Prueba con otra búsqueda o limpia los filtros." : "Las alertas comerciales aparecerán aquí."}</p>{query || statusFilter !== "all" ? <button className="archive-toggle" onClick={clearFilters} type="button">Limpiar filtros</button> : null}</div>
        )}
      </section>
    </>
  );
}