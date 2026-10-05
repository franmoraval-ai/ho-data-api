"use client";

import { Archive, ClockAlert, RotateCcw, Search, Trash2, UserRoundCheck, X } from "lucide-react";
import { useActionState, useDeferredValue, useState } from "react";

import {
  deleteArchivedLead,
  setLeadArchived,
  type LeadStage,
  type LeadUpdateState,
  updateLeadStage,
} from "./actions";

const initialLeadUpdateState: LeadUpdateState = {};
const staleLeadAgeMs = 7 * 24 * 60 * 60 * 1000;

const stages: Array<{ key: LeadStage; label: string }> = [
  { key: "new", label: "Nuevo" },
  { key: "qualified", label: "Calificado" },
  { key: "follow_up", label: "Seguimiento" },
  { key: "demo", label: "Demo" },
  { key: "proposal", label: "Propuesta" },
  { key: "won", label: "Ganado" },
  { key: "lost", label: "Perdido" },
];

export type PipelineLead = {
  id: string;
  business_name: string | null;
  contact_person: string | null;
  need_summary: string | null;
  current_system: string | null;
  company_size: string | null;
  interest: string | null;
  stage: string | null;
  qualified: boolean | null;
  human_followup: boolean | null;
  updated_at: string;
};

export function PipelineBoard({
  leads,
  referenceDate,
  archived = false,
}: {
  leads: PipelineLead[];
  referenceDate: string;
  archived?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [staleOnly, setStaleOnly] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLocaleLowerCase("es"));
  const staleBefore = new Date(referenceDate).getTime() - staleLeadAgeMs;
  const isStale = (lead: PipelineLead) =>
    !["won", "lost"].includes(lead.stage ?? "new") &&
    new Date(lead.updated_at).getTime() <= staleBefore;
  const filteredLeads = leads.filter((lead) => {
    if (followUpOnly && !lead.human_followup) return false;
    if (staleOnly && !isStale(lead)) return false;
    if (!deferredQuery) return true;
    return [lead.business_name, lead.contact_person, lead.need_summary, lead.interest]
      .filter(Boolean)
      .some((value) => value!.toLocaleLowerCase("es").includes(deferredQuery));
  });

  return (
    <>
      <div className="pipeline-toolbar">
        <label className="pipeline-search">
          <Search aria-hidden="true" size={17} />
          <span className="sr-only">Buscar oportunidades</span>
          <input
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar contacto, empresa o necesidad"
            type="search"
            value={query}
          />
          {query ? (
            <button
              aria-label="Limpiar búsqueda"
              className="pipeline-clear-search"
              onClick={() => setQuery("")}
              title="Limpiar búsqueda"
              type="button"
            >
              <X aria-hidden="true" size={15} />
            </button>
          ) : null}
        </label>
        <label className="follow-up-filter">
          <input
            checked={followUpOnly}
            onChange={(event) => setFollowUpOnly(event.target.checked)}
            type="checkbox"
          />
          <UserRoundCheck aria-hidden="true" size={17} />
          Seguimiento requerido
        </label>
        <label className="follow-up-filter">
          <input
            checked={staleOnly}
            onChange={(event) => setStaleOnly(event.target.checked)}
            type="checkbox"
          />
          <ClockAlert aria-hidden="true" size={17} />
          Sin actividad 7 días
        </label>
        <span aria-live="polite" className="record-count">{filteredLeads.length} visibles</span>
      </div>

      {!filteredLeads.length && (query || followUpOnly || staleOnly) ? (
        <div className="pipeline-filter-empty">
          <p>No hay oportunidades que coincidan con los filtros.</p>
          <button
            onClick={() => {
              setQuery("");
              setFollowUpOnly(false);
              setStaleOnly(false);
            }}
            type="button"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <section className="pipeline-board" aria-label="Pipeline comercial">
        {stages.map((stage) => {
          const stageLeads = filteredLeads.filter(
            (lead) => (lead.stage ?? "new") === stage.key
          );

          return (
            <div className={`pipeline-column pipeline-column-${stage.key}`} key={stage.key}>
              <header>
                <span>{stage.label}</span>
                <strong>{stageLeads.length}</strong>
              </header>
              <div className="pipeline-cards">
                {stageLeads.map((lead) => (
                  <LeadCard archived={archived} key={lead.id} lead={lead} stale={isStale(lead)} />
                ))}
                {!stageLeads.length ? <p className="pipeline-empty">Sin oportunidades</p> : null}
              </div>
            </div>
          );
        })}
        </section>
      )}
    </>
  );
}

function LeadCard({ lead, archived, stale }: { lead: PipelineLead; archived: boolean; stale: boolean }) {
  const [state, action, pending] = useActionState(
    updateLeadStage,
    initialLeadUpdateState
  );

  return (
    <article className="lead-card">
      <div className="lead-card-heading">
        <span className="contact-avatar">
          {(lead.contact_person ?? lead.business_name ?? "L").charAt(0).toUpperCase()}
        </span>
        <div>
          <strong>{lead.business_name ?? "Empresa no indicada"}</strong>
          <span>{lead.contact_person ?? "Contacto sin nombre"}</span>
        </div>
      </div>
      <p>{lead.need_summary ?? "Sin necesidad resumida"}</p>
      <dl className="lead-card-facts">
        <div><dt>Interés</dt><dd>{lead.interest ?? "Por definir"}</dd></div>
        <div><dt>Sistema</dt><dd>{lead.current_system ?? "No indicado"}</dd></div>
        <div><dt>Tamaño</dt><dd>{lead.company_size ?? "No indicado"}</dd></div>
      </dl>
      <div className="lead-card-meta">
        <div className="lead-card-badges">
          {lead.human_followup ? <span className="follow-up-badge">Seguimiento</span> : null}
          {stale ? <span className="stale-badge"><ClockAlert aria-hidden="true" size={11} />7+ días</span> : null}
        </div>
        <time dateTime={lead.updated_at}>
          {new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(lead.updated_at))}
        </time>
      </div>
      <div className="lead-card-actions">
        {!archived ? (
          <form action={action} className="lead-stage-form">
            <input name="lead_id" type="hidden" value={lead.id} />
            <select defaultValue={lead.stage ?? "new"} name="stage" title="Etapa comercial">
              {stages.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}
            </select>
            <button disabled={pending} type="submit">{pending ? "..." : "Mover"}</button>
          </form>
        ) : null}
        <form action={setLeadArchived} onSubmit={(event) => {
          if (!archived && !window.confirm(`¿Archivar la oportunidad de ${lead.business_name ?? lead.contact_person ?? "este contacto"}? Podrás restaurarla desde el historial.`)) event.preventDefault();
        }}>
          <input name="lead_id" type="hidden" value={lead.id} />
          <input name="archived" type="hidden" value={String(!archived)} />
          <button className="lead-archive-button" title={archived ? "Restaurar oportunidad" : "Archivar oportunidad"} type="submit">{archived ? <RotateCcw aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}<span>{archived ? "Restaurar" : "Archivar"}</span></button>
        </form>
        {archived ? (
          <form action={deleteArchivedLead} onSubmit={(event) => {
            if (!window.confirm(`Se eliminará definitivamente la oportunidad de ${lead.business_name ?? lead.contact_person ?? "este contacto"}. El contacto y la conversación se conservarán. ¿Continuar?`)) event.preventDefault();
          }}>
            <input name="lead_id" type="hidden" value={lead.id} />
            <button aria-label="Eliminar oportunidad definitivamente" className="lead-delete-button" title="Eliminar oportunidad definitivamente" type="submit"><Trash2 aria-hidden="true" size={15} /><span>Eliminar</span></button>
          </form>
        ) : null}
      </div>
      {state.error || state.success ? (
        <span className={state.error ? "card-message error" : "card-message"}>
          {state.error ?? state.success}
        </span>
      ) : null}
    </article>
  );
}