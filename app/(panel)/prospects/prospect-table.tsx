"use client";

import { Archive, CircleUserRound, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { setLeadArchived } from "../leads/actions";

const stageLabels: Record<string, string> = {
  new: "Nuevo",
  qualified: "Calificado",
  follow_up: "Seguimiento",
  demo: "Demo",
  proposal: "Propuesta",
  won: "Ganado",
  lost: "Perdido",
};

export type ProspectTableItem = {
  id: string;
  business_name: string | null;
  contact_person: string | null;
  need_summary: string | null;
  stage: string | null;
  human_followup: boolean | null;
  updated_at: string;
};

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function ProspectTable({ prospects }: { prospects: ProspectTableItem[] }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const visibleProspects = prospects.filter((prospect) => {
    if (stage !== "all" && (prospect.stage ?? "new") !== stage) return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${prospect.contact_person ?? ""} ${prospect.business_name ?? ""} ${prospect.need_summary ?? ""}`).includes(deferredQuery);
  });
  const clearFilters = () => {
    setQuery("");
    setStage("all");
  };

  return (
    <>
      <div className="prospect-toolbar">
        <label className="pipeline-search">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">Buscar prospectos</span>
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar contacto, empresa o necesidad" type="search" value={query} />
          {query ? <button aria-label="Limpiar búsqueda" className="pipeline-clear-search" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={15} /></button> : null}
        </label>
        <label className="notification-status-filter">
          <span>Etapa</span>
          <select onChange={(event) => setStage(event.target.value)} value={stage}>
            <option value="all">Todas</option>
            {Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <span aria-live="polite" className="record-count">{visibleProspects.length} visibles</span>
      </div>

      <section className="data-panel">
        {visibleProspects.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Contacto</th><th>Empresa</th><th>Necesidad</th><th>Etapa</th><th>Seguimiento</th><th>Actividad</th><th><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>{visibleProspects.map((prospect) => (
                <tr key={prospect.id}>
                  <td><div className="table-identity"><CircleUserRound aria-hidden="true" size={18} /><strong>{prospect.contact_person ?? "Sin nombre"}</strong></div></td>
                  <td>{prospect.business_name ?? "No indicada"}</td>
                  <td className="table-summary">{prospect.need_summary ?? "Sin resumen"}</td>
                  <td><span className={`stage-badge stage-${prospect.stage ?? "new"}`}>{stageLabels[prospect.stage ?? "new"] ?? prospect.stage}</span></td>
                  <td>{prospect.human_followup ? "Requerido" : "Automático"}</td>
                  <td><time className="table-date" dateTime={prospect.updated_at}>{new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(prospect.updated_at))}</time></td>
                  <td><form action={setLeadArchived} onSubmit={(event) => {
                    if (!window.confirm(`¿Archivar la oportunidad de ${prospect.business_name ?? prospect.contact_person ?? "este contacto"}? Podrás restaurarla desde el historial.`)) event.preventDefault();
                  }}><input name="lead_id" type="hidden" value={prospect.id} /><input name="archived" type="hidden" value="true" /><button className="icon-action danger" title="Archivar prospecto" type="submit"><Archive aria-hidden="true" size={16} /><span className="sr-only">Archivar prospecto</span></button></form></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><CircleUserRound aria-hidden="true" size={28} /><h2>{query || stage !== "all" ? "No hay coincidencias" : "No hay prospectos"}</h2><p>{query || stage !== "all" ? "Prueba con otra búsqueda o etapa." : "Los nuevos leads comerciales aparecerán aquí."}</p>{query || stage !== "all" ? <button className="archive-toggle" onClick={clearFilters} type="button">Limpiar filtros</button> : null}</div>
        )}
      </section>
    </>
  );
}