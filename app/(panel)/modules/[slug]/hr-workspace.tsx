"use client";

import { ClipboardPlus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import {
  createHrEvaluation,
  createHrPerson,
  createHrRequest,
  reviewHrEvaluation,
  updateHrPersonStatus,
  updateHrRequestStatus,
  type HrActionState,
} from "./actions";

const initialHrActionState: HrActionState = {};

export type HrPerson = { id: string; full_name: string; person_type: string; position: string | null; department: string | null; status: string };
export type HrRequest = { id: string; title: string; request_type: string; status: string; created_at: string };
export type HrEvaluation = { id: string; name: string; status: string; human_review_status: string; created_at: string };

export function HrWorkspace({ people, requests, evaluations }: {
  people: HrPerson[];
  requests: HrRequest[];
  evaluations: HrEvaluation[];
}) {
  const [personState, personAction, personPending] = useActionState(createHrPerson, initialHrActionState);
  const [requestState, requestAction, requestPending] = useActionState(createHrRequest, initialHrActionState);
  const [evaluationState, evaluationAction, evaluationPending] = useActionState(createHrEvaluation, initialHrActionState);

  return (
    <div className="hr-workspace">
      <section className="hr-form-grid">
        <form action={personAction} className="content-panel hr-compact-form">
          <div className="section-heading"><div><p className="eyebrow">Personas</p><h2>Registrar persona</h2></div><UserPlus aria-hidden="true" size={20} /></div>
          <label>Nombre<input name="full_name" required /></label>
          <label>Tipo<select name="person_type"><option value="employee">Colaborador</option><option value="candidate">Candidato</option></select></label>
          <label>Puesto<input name="position" /></label>
          <label>Departamento<input name="department" /></label>
          <label>Correo<input name="email" type="email" /></label>
          <label>Teléfono<input name="phone" /></label>
          <button className="save-button" disabled={personPending} type="submit">Registrar</button>
          <ActionMessage state={personState} />
        </form>

        <form action={requestAction} className="content-panel hr-compact-form">
          <div className="section-heading"><div><p className="eyebrow">Solicitudes</p><h2>Nueva solicitud</h2></div><ClipboardPlus aria-hidden="true" size={20} /></div>
          <label>Persona<select name="person_id"><option value="">Sin asignar</option>{people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}</select></label>
          <label>Tipo<select name="request_type"><option value="vacation">Vacaciones</option><option value="permission">Permiso</option><option value="sick_leave">Incapacidad</option><option value="certificate">Constancia</option><option value="inquiry">Consulta</option><option value="document">Documento</option><option value="other">Otro</option></select></label>
          <label>Título<input name="title" required /></label>
          <label>Descripción<textarea name="description" rows={2} /></label>
          <label>Inicio<input name="starts_on" type="date" /></label>
          <label>Fin<input name="ends_on" type="date" /></label>
          <button className="save-button" disabled={requestPending} type="submit">Registrar</button>
          <ActionMessage state={requestState} />
        </form>

        <form action={evaluationAction} className="content-panel hr-compact-form">
          <div className="section-heading"><div><p className="eyebrow">Evaluaciones</p><h2>Nueva evaluación</h2></div></div>
          <label>Persona<select name="person_id" required><option value="">Selecciona</option>{people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}</select></label>
          <label>Nombre<input defaultValue="Test Situacional Oficial de Seguridad" name="name" required /></label>
          <button className="save-button" disabled={evaluationPending} type="submit">Crear evaluación</button>
          <ActionMessage state={evaluationState} />
        </form>
      </section>

      <section className="hr-data-grid">
        <div className="content-panel"><div className="section-heading"><div><p className="eyebrow">Directorio</p><h2>Personas recientes</h2></div></div><div className="hr-record-list">{people.map((person) => <PersonRow key={person.id} person={person} />)}</div></div>
        <div className="content-panel"><div className="section-heading"><div><p className="eyebrow">Operación</p><h2>Solicitudes recientes</h2></div></div><div className="hr-record-list">{requests.map((request) => <RequestRow key={request.id} request={request} />)}</div></div>
        <div className="content-panel"><div className="section-heading"><div><p className="eyebrow">Revisión humana</p><h2>Evaluaciones</h2></div></div><div className="hr-record-list">{evaluations.map((evaluation) => <EvaluationRow key={evaluation.id} evaluation={evaluation} />)}</div></div>
      </section>
    </div>
  );
}

function PersonRow({ person }: { person: HrPerson }) {
  const [state, action, pending] = useActionState(updateHrPersonStatus, initialHrActionState);
  return <form action={action} className="hr-record"><input name="person_id" type="hidden" value={person.id} /><div><Link className="hr-person-link" href={`/modules/hr/people/${person.id}`}>{person.full_name}</Link><span>{person.position ?? person.person_type} · {person.department ?? "Sin área"}</span></div><select defaultValue={person.status} name="status"><option value="active">Activo</option><option value="inactive">Inactivo</option><option value="on_leave">Ausente</option><option value="hired">Contratado</option><option value="rejected">Descartado</option><option value="archived">Archivado</option></select><button disabled={pending}>Guardar</button><ActionMessage state={state} /></form>;
}

function RequestRow({ request }: { request: HrRequest }) {
  const [state, action, pending] = useActionState(updateHrRequestStatus, initialHrActionState);
  return <form action={action} className="hr-record"><input name="request_id" type="hidden" value={request.id} /><div><strong>{request.title}</strong><span>{request.request_type}</span></div><select defaultValue={request.status} name="status"><option value="pending">Pendiente</option><option value="in_review">En revisión</option><option value="approved">Aprobada</option><option value="rejected">Rechazada</option><option value="resolved">Resuelta</option><option value="cancelled">Cancelada</option></select><button disabled={pending}>Guardar</button><ActionMessage state={state} /></form>;
}

function EvaluationRow({ evaluation }: { evaluation: HrEvaluation }) {
  const [state, action, pending] = useActionState(reviewHrEvaluation, initialHrActionState);
  return <form action={action} className="hr-record"><input name="evaluation_id" type="hidden" value={evaluation.id} /><div><strong>{evaluation.name}</strong><span>{evaluation.human_review_status === "reviewed" ? "Revisada" : "Pendiente de revisión humana"}</span></div><span className={`status-dot ${evaluation.status === "reviewed" ? "active" : ""}`}>{evaluation.status}</span><button disabled={pending || evaluation.status === "reviewed"}>Revisar</button><ActionMessage state={state} /></form>;
}

function ActionMessage({ state }: { state: HrActionState }) {
  return state.error || state.success ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null;
}