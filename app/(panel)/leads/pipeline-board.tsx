"use client";

import { Archive, RotateCcw, Search, UserRoundCheck } from "lucide-react";
import { useActionState, useDeferredValue, useState } from "react";

import {
  setLeadArchived,
  type LeadStage,
  type LeadUpdateState,
  updateLeadStage,
} from "./actions";

const initialLeadUpdateState: LeadUpdateState = {};

const stages: Array<{ key: LeadStage; label: string }> = [
  { key: "new", label: "New" },
  { key: "qualified", label: "Qualified" },
  { key: "follow_up", label: "Follow-up" },
  { key: "demo", label: "Demo" },
  { key: "proposal", label: "Proposal" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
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

export function PipelineBoard({ leads, archived = false }: { leads: PipelineLead[]; archived?: boolean }) {
  const [query, setQuery] = useState("");
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLocaleLowerCase("es"));
  const filteredLeads = leads.filter((lead) => {
    if (followUpOnly && !lead.human_followup) return false;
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
        <span className="record-count">{filteredLeads.length} visibles</span>
      </div>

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
                  <LeadCard archived={archived} key={lead.id} lead={lead} />
                ))}
                {!stageLeads.length ? <p className="pipeline-empty">Sin oportunidades</p> : null}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}

function LeadCard({ lead, archived }: { lead: PipelineLead; archived: boolean }) {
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
        {lead.human_followup ? <span className="follow-up-badge">Seguimiento</span> : <span />}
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
        <form action={setLeadArchived}>
          <input name="lead_id" type="hidden" value={lead.id} />
          <input name="archived" type="hidden" value={String(!archived)} />
          <button className="lead-archive-button" title={archived ? "Restaurar oportunidad" : "Archivar oportunidad"} type="submit">{archived ? <RotateCcw aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}<span>{archived ? "Restaurar" : "Archivar"}</span></button>
        </form>
      </div>
      {state.error || state.success ? (
        <span className={state.error ? "card-message error" : "card-message"}>
          {state.error ?? state.success}
        </span>
      ) : null}
    </article>
  );
}