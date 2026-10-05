"use client";

import { ClipboardCheck, Pencil, Save, Trash2 } from "lucide-react";
import { useActionState } from "react";

import {
  changeCaseFileStatus,
  deleteCaseFile,
  type CaseActionState,
  updateCaseFile,
  updateCaseRequirement,
} from "../../case-actions";

const initialState: CaseActionState = {};

export type EditableCaseFile = {
  id: string;
  status: string;
  applicant_name: string;
  applicant_phone: string | null;
  process_type: string;
  priority: string;
  notes: string | null;
  due_at: string | null;
};

export type CaseRequirement = {
  id: string;
  requirement_key: string;
  label: string;
  required: boolean;
  status: string;
  review_note: string | null;
  received_at: string | null;
};

const requirementStatusLabels: Record<string, string> = {
  missing: "Pendiente",
  received: "Recibido",
  approved: "Aprobado",
  rejected: "Rechazado",
  not_applicable: "No aplica",
};

function dateTimeLocalValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function ActionMessage({ state }: { state: CaseActionState }) {
  if (!state.error && !state.success) return null;
  return <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span>;
}

export function CaseDetailsManager({ caseFile, requirements }: {
  caseFile: EditableCaseFile;
  requirements: CaseRequirement[];
}) {
  const [editState, editAction, editPending] = useActionState(updateCaseFile, initialState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteCaseFile, initialState);
  const [processState, processAction, processPending] = useActionState(changeCaseFileStatus, initialState);
  const resolvedCount = requirements.filter((requirement) => ["received", "approved", "not_applicable"].includes(requirement.status)).length;
  const pendingCount = requirements.length - resolvedCount;
  const progress = requirements.length ? Math.round((resolvedCount / requirements.length) * 100) : 0;
  const controlPasValidation = requirements.find((requirement) => requirement.requirement_key === "validacion_controlpas");
  const requiredDocumentsComplete = requirements.every((requirement) =>
    !requirement.required || requirement.requirement_key === "comprobante_pago_sinpe" || ["received", "approved", "not_applicable"].includes(requirement.status)
  );
  const canRequestPayment =
    caseFile.status !== "ready_to_submit" &&
    controlPasValidation?.status === "approved" &&
    requiredDocumentsComplete;

  return (
    <>
      <section className="content-panel case-edit-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Datos operativos</p><h2>Editar expediente</h2></div>
          <Pencil aria-hidden="true" size={20} />
        </div>
        <form action={editAction} className="case-edit-form">
          <input name="case_file_id" type="hidden" value={caseFile.id} />
          <label>Solicitante<input defaultValue={caseFile.applicant_name} maxLength={160} name="applicant_name" required /></label>
          <label>WhatsApp<input defaultValue={caseFile.applicant_phone ?? ""} inputMode="tel" maxLength={40} name="applicant_phone" /></label>
          <label className="case-field-wide">Tipo de trámite<input defaultValue={caseFile.process_type} maxLength={160} name="process_type" required /></label>
          <label>Prioridad<select defaultValue={caseFile.priority} name="priority"><option value="low">Baja</option><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option></select></label>
          <label>Fecha límite<input defaultValue={dateTimeLocalValue(caseFile.due_at)} name="due_at" type="datetime-local" /></label>
          <label className="case-field-full">Notas<textarea defaultValue={caseFile.notes ?? ""} maxLength={2000} name="notes" rows={4} /></label>
          <div className="case-form-actions"><button className="save-button" disabled={editPending} type="submit"><Save aria-hidden="true" size={16} />Guardar cambios</button><ActionMessage state={editState} /></div>
        </form>
      </section>

      <section className="content-panel case-requirements-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Control documental</p><h2>Lista de requisitos</h2></div>
          <ClipboardCheck aria-hidden="true" size={21} />
        </div>
        {requirements.length ? (
          <>
            <div className="case-checklist-progress">
              <div><strong>{resolvedCount} de {requirements.length} resueltos</strong><span>{pendingCount ? `${pendingCount} ${pendingCount === 1 ? "pendiente" : "pendientes"}` : "Checklist completo"}</span></div>
              <div aria-label={`${progress}% del checklist resuelto`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={progress} role="progressbar"><span style={{ width: `${progress}%` }} /></div>
            </div>
            <div className="case-requirement-list">{requirements.map((requirement, index) => <RequirementRow caseFileId={caseFile.id} index={index + 1} key={requirement.id} requirement={requirement} />)}</div>
          </>
        ) : <p className="case-empty-copy">Este expediente no tiene requisitos configurados.</p>}
      </section>

      <section className="content-panel case-process-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Aprobación final</p><h2>Tramitar expediente</h2></div>
          <ClipboardCheck aria-hidden="true" size={21} />
        </div>
        <p>{caseFile.status === "ready_to_submit"
          ? "La solicitud de depósito ya fue habilitada para este expediente."
          : canRequestPayment
            ? "La documentación y la captura de ControlPAS están aprobadas. Ya puede solicitar el depósito."
            : controlPasValidation?.status === "received"
              ? "La captura de ControlPAS está recibida. Seleccione Aprobado y guarde ese requisito para habilitar Tramitar."
              : "Complete los documentos obligatorios y apruebe la captura de validación en ControlPAS para habilitar el trámite."}</p>
        <form action={processAction} className="case-form-actions">
          <input name="case_file_id" type="hidden" value={caseFile.id} />
          <input name="status" type="hidden" value="ready_to_submit" />
          <button className="save-button" disabled={!canRequestPayment || processPending} type="submit"><Save aria-hidden="true" size={16} />Tramitar</button>
          <ActionMessage state={processState} />
        </form>
      </section>

      <section className="content-panel case-danger-zone">
        <div><p className="eyebrow">Acción irreversible</p><h2>Eliminar expediente</h2><p>Elimina la ficha, el checklist y todos sus archivos. El contacto y la conversación de WhatsApp se conservan.</p></div>
        <form
          action={deleteAction}
          onSubmit={(event) => {
            if (!window.confirm(`Se eliminará definitivamente el expediente de ${caseFile.applicant_name} y todos sus archivos. ¿Continuar?`)) event.preventDefault();
          }}
        >
          <input name="case_file_id" type="hidden" value={caseFile.id} />
          <button className="danger-button" disabled={deletePending} type="submit"><Trash2 aria-hidden="true" size={16} />Eliminar expediente</button>
          <ActionMessage state={deleteState} />
        </form>
      </section>
    </>
  );
}

function RequirementRow({ caseFileId, index, requirement }: { caseFileId: string; index: number; requirement: CaseRequirement }) {
  const [state, action, pending] = useActionState(updateCaseRequirement, initialState);
  const receivedAt = requirement.received_at
    ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(requirement.received_at))
    : null;

  return (
    <form action={action} className={`case-requirement-row requirement-${requirement.status}`}>
      <input name="case_file_id" type="hidden" value={caseFileId} />
      <input name="requirement_id" type="hidden" value={requirement.id} />
      <div className="case-requirement-identity"><span className="case-requirement-number">{index}</span><div><strong>{requirement.label}</strong><span>{requirement.requirement_key === "validacion_controlpas" ? "Validación interna" : requirement.required ? "Obligatorio" : "Condicional"}{receivedAt ? <> · recibido <time dateTime={requirement.received_at ?? undefined} suppressHydrationWarning>{receivedAt}</time></> : null}</span></div></div>
      <select aria-label={`Estado de ${requirement.label}`} defaultValue={requirement.status} name="status">{Object.entries(requirementStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <input aria-label={`Nota de ${requirement.label}`} defaultValue={requirement.review_note ?? ""} maxLength={500} name="review_note" placeholder="Nota de revisión" />
      <button disabled={pending} type="submit"><Save aria-hidden="true" size={15} /><span>Guardar</span></button>
      <ActionMessage state={state} />
    </form>
  );
}