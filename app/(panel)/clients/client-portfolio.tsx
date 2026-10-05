"use client";

import { ArrowUpRight, Building2, CalendarClock, Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

const renewalWindowMs = 30 * 24 * 60 * 60 * 1000;

const lifecycleLabels: Record<string, string> = {
  qualified: "Calificado",
  customer: "Cliente",
  paused: "Pausado",
  churned: "Finalizado",
};

export type ClientPortfolioItem = {
  id: string;
  name: string;
  lifecycle: string;
  service_status: string;
  primary_contact_name: string | null;
  next_renewal_at: string | null;
};

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`))
    : "Sin definir";
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function ClientPortfolio({
  clients,
  ended,
  referenceDate,
}: {
  clients: ClientPortfolioItem[];
  ended: boolean;
  referenceDate: string;
}) {
  const [query, setQuery] = useState("");
  const [renewalOnly, setRenewalOnly] = useState(false);
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const referenceTime = new Date(referenceDate).getTime();
  const renewalLimit = referenceTime + renewalWindowMs;
  const getRenewalStatus = (client: ClientPortfolioItem) => {
    if (ended || !client.next_renewal_at) return null;
    const renewalTime = new Date(`${client.next_renewal_at}T00:00:00`).getTime();
    if (renewalTime < referenceTime) return "overdue";
    if (renewalTime <= renewalLimit) return "due";
    return null;
  };
  const filteredClients = clients.filter((client) => {
    if (renewalOnly && !getRenewalStatus(client)) return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${client.name} ${client.primary_contact_name ?? ""}`).includes(deferredQuery);
  });

  return (
    <>
      <div className="portfolio-toolbar">
        <label className="pipeline-search">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">Buscar clientes</span>
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar empresa o contacto" type="search" value={query} />
          {query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}
        </label>
        {!ended ? (
          <label className="follow-up-filter">
            <input checked={renewalOnly} onChange={(event) => setRenewalOnly(event.target.checked)} type="checkbox" />
            <CalendarClock aria-hidden="true" size={17} />
            Renovación en 30 días
          </label>
        ) : null}
        <span aria-live="polite" className="record-count">{filteredClients.length} visibles</span>
      </div>

      <section className="data-panel">
        {filteredClients.length ? (
          <div className="client-list">
            {filteredClients.map((client) => {
              const renewalStatus = getRenewalStatus(client);
              return (
                <Link className="client-row" href={`/clients/${client.id}`} key={client.id}>
                  <span className="row-icon"><Building2 aria-hidden="true" size={19} /></span>
                  <div className="client-main"><strong>{client.name}</strong><span>{client.primary_contact_name ?? "Contacto por definir"}</span></div>
                  <div className="client-status"><span className={`stage-badge lifecycle-${client.lifecycle}`}>{lifecycleLabels[client.lifecycle] ?? client.lifecycle}</span><small>{client.service_status}</small></div>
                  <div className="client-date"><span>Renovación</span><strong>{formatDate(client.next_renewal_at)}</strong>{renewalStatus ? <small className={`renewal-badge renewal-${renewalStatus}`}>{renewalStatus === "overdue" ? "Vencida" : "Próxima"}</small> : null}</div>
                  <ArrowUpRight aria-hidden="true" size={18} />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><Building2 aria-hidden="true" size={28} /><h2>{query || renewalOnly ? "No hay coincidencias" : ended ? "No hay clientes finalizados" : "No hay clientes activos"}</h2><p>{query || renewalOnly ? "Prueba con otra búsqueda o limpia los filtros." : ended ? "Las relaciones finalizadas aparecerán aquí." : "Las empresas promovidas a cliente aparecerán aquí."}</p>{query || renewalOnly ? <button className="archive-toggle" onClick={() => { setQuery(""); setRenewalOnly(false); }} type="button">Limpiar filtros</button> : null}</div>
        )}
      </section>
    </>
  );
}