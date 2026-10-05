"use client";

import { FolderPlus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { changeCaseFileStatus, createCaseFile, deleteCaseFile, type CaseActionState } from "./case-actions";

const initialState: CaseActionState = {};

export type CaseFile = {
  id: string;
  applicant_name: string;
  applicant_phone: string | null;
  process_type: string;
  status: string;
  priority: string;
  created_at: string;
};

const statusLabels: Record<string, string> = {
  new: "Nuevo",
  collecting: "Recopilando",
  incomplete: "Incompleto",
  ready_for_review: "Listo para revisar",
  in_review: "En revisión",
  ready_to_submit: "Para tramitar",
  submitted: "Presentado",
  incident: "Con incidencia",
  completed: "Completado",
  cancelled: "Cancelado",
};

const selectableStatuses = Object.entries(statusLabels).filter(([status]) => status !== "ready_to_submit");

const priorityLabels: Record<string, string> = {
  low: "Baja",
  normal: "Normal",
  high: "Alta",
  urgent: "Urgente",
};

const processLabels: Record<string, string> = {
  inscripcion_agente_seguridad: "Inscripción de agente de seguridad",
  renovacion_agente_seguridad: "Renovación de agente de seguridad",
  exclusion_agente_seguridad: "Exclusión de agente de seguridad",
  seguimiento_tramite: "Seguimiento de trámite",
  portacion_persona_fisica: "Portación de persona física",
  otro: "Otro trámite",
};

export function CaseWorkspace({ canManage, records }: { canManage: boolean; records: CaseFile[] }) {
  const [createState, createAction, createPending] = useActionState(createCaseFile, initialState);

  return (
    <div className="hr-workspace">
      {canManage ? (
        <section className="hr-form-grid">
          <form action={createAction} className="content-panel hr-compact-form">
            <div className="section-heading"><div><p className="eyebrow">Ingreso manual</p><h2>Nuevo expediente</h2></div><FolderPlus aria-hidden="true" size={20} /></div>
            <label>Solicitante<input maxLength={160} name="applicant_name" required /></label>
            <label>WhatsApp<input inputMode="tel" maxLength={40} name="applicant_phone" /></label>
            <label>Tipo de trámite<input defaultValue="Permiso de portación" maxLength={160} name="process_type" required /></label>
            <label>Prioridad<select defaultValue="normal" name="priority"><option value="low">Baja</option><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option></select></label>
            <label>Notas<textarea maxLength={2000} name="notes" rows={3} /></label>
            <button className="save-button" disabled={createPending} type="submit">Crear expediente</button>
            <ActionMessage state={createState} />
          </form>
        </section>
      ) : null}

      <section className="content-panel">
        <div className="section-heading"><div><p className="eyebrow">Cola operativa</p><h2>Expedientes por orden de ingreso</h2></div></div>
        {records.length ? (
          <div className="hr-record-list">{records.map((record) => <CaseRow canManage={canManage} key={record.id} record={record} />)}</div>
        ) : (
          <div className="empty-state"><FolderPlus aria-hidden="true" size={28} /><h2>Sin expedientes</h2><p>Los nuevos trámites aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}

function CaseRow({ canManage, record }: { canManage: boolean; record: CaseFile }) {
  const [state, action, pending] = useActionState(changeCaseFileStatus, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteCaseFile, initialState);
  const createdAt = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(record.created_at));

  return (
    <form action={action} className="hr-record">
      <input name="case_file_id" type="hidden" value={record.id} />
      <div><Link className="hr-person-link" href={`/modules/expedientes/cases/${record.id}`}>{record.applicant_name}</Link><span>{processLabels[record.process_type] ?? record.process_type} · {record.applicant_phone ?? "Sin teléfono"} · <time dateTime={record.created_at} suppressHydrationWarning>{createdAt}</time></span></div>
      <span className={`priority-badge priority-${record.priority}`}>{priorityLabels[record.priority] ?? record.priority}</span>
      {canManage ? <><select defaultValue={record.status} name="status">{record.status === "ready_to_submit" ? <option value="ready_to_submit">Para tramitar</option> : null}{selectableStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="case-row-save" disabled={pending} type="submit">Guardar</button><button aria-label={`Eliminar expediente de ${record.applicant_name}`} className="case-row-delete" disabled={deletePending} formAction={deleteAction} onClick={(event) => { if (!window.confirm(`Se eliminará definitivamente el expediente de ${record.applicant_name} y todos sus archivos. ¿Continuar?`)) event.preventDefault(); }} title="Eliminar expediente" type="submit"><Trash2 aria-hidden="true" size={16} /></button></> : <span className="status-dot">{statusLabels[record.status] ?? record.status}</span>}
      <ActionMessage state={state} />
      <ActionMessage state={deleteState} />
    </form>
  );
}

function ActionMessage({ state }: { state: CaseActionState }) {
  return state.error || state.success ? <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null;
}