"use client";

import { ScrollText, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

export type AuditHistoryItem = {
  id: string;
  action: string;
  actor: string;
  resource: string;
  resourceType: string;
  before: string;
  after: string;
  createdAt: string;
};

const resourceLabels: Record<string, string> = {
  company_member: "Usuarios",
  company: "Clientes",
  lead: "Oportunidades",
  contact: "Contactos",
  conversation: "Conversaciones",
  notification: "Notificaciones",
  whatsapp_number: "WhatsApp",
  product: "Productos",
  dashboard_module: "Módulos",
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function AuditHistory({ events }: { events: AuditHistoryItem[] }) {
  const [query, setQuery] = useState("");
  const [resourceType, setResourceType] = useState("all");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const availableTypes = [...new Set(events.map((event) => event.resourceType))];
  const visibleEvents = events.filter((event) => {
    if (resourceType !== "all" && event.resourceType !== resourceType) return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${event.action} ${event.actor} ${event.resource} ${event.before} ${event.after}`).includes(deferredQuery);
  });
  const clearFilters = () => {
    setQuery("");
    setResourceType("all");
  };

  return (
    <>
      <div className="audit-toolbar">
        <label className="pipeline-search"><Search aria-hidden="true" size={17} /><span className="sr-only">Buscar eventos de auditoría</span><input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar acción, responsable o recurso" type="search" value={query} />{query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}</label>
        <label className="notification-status-filter"><span>Área</span><select onChange={(event) => setResourceType(event.target.value)} value={resourceType}><option value="all">Todas</option>{availableTypes.map((type) => <option key={type} value={type}>{resourceLabels[type] ?? type}</option>)}</select></label>
        <span aria-live="polite" className="record-count">{visibleEvents.length} visibles</span>
      </div>
      <section className="data-panel">
        {visibleEvents.length ? <div className="table-scroll"><table className="data-table audit-table"><thead><tr><th>Acción</th><th>Responsable</th><th>Recurso afectado</th><th>Cambio</th><th>Fecha</th></tr></thead><tbody>{visibleEvents.map((event) => <tr key={event.id}><td><strong>{event.action}</strong></td><td>{event.actor}</td><td>{event.resource}</td><td className="audit-change"><span>{event.before}</span><strong>{event.after}</strong></td><td><time dateTime={event.createdAt}>{new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.createdAt))}</time></td></tr>)}</tbody></table></div> : <div className="empty-state"><ScrollText aria-hidden="true" size={28} /><h2>No hay coincidencias</h2><p>Prueba con otra búsqueda o área.</p><button className="archive-toggle" onClick={clearFilters} type="button">Limpiar filtros</button></div>}
      </section>
    </>
  );
}