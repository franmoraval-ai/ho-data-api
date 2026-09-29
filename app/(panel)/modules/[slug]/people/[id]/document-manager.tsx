"use client";

import { Download, FileText, Trash2, Upload } from "lucide-react";
import { useActionState } from "react";

import {
  deleteHrDocument,
  type HrActionState,
  uploadHrDocument,
} from "../../actions";

const initialHrActionState: HrActionState = {};

export type HrDocument = {
  id: string;
  document_type: string;
  file_name: string;
  size_bytes: number;
  created_at: string;
  download_url: string | null;
};

const typeLabels: Record<string, string> = {
  contract: "Contrato",
  identification: "Identificación",
  resume: "Currículum",
  certificate: "Constancia",
  other: "Otro",
};

function formatSize(value: number) {
  return value < 1024 * 1024
    ? `${Math.ceil(value / 1024)} KB`
    : `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(value));
}

export function DocumentManager({
  personId,
  documents,
}: {
  personId: string;
  documents: HrDocument[];
}) {
  const [state, action, pending] = useActionState(
    uploadHrDocument,
    initialHrActionState
  );

  return (
    <section className="content-panel hr-document-panel">
      <div className="section-heading">
        <div><p className="eyebrow">Expediente digital</p><h2>Documentos</h2></div>
        <FileText aria-hidden="true" size={22} />
      </div>

      <form action={action} className="hr-document-upload">
        <input name="person_id" type="hidden" value={personId} />
        <label>Tipo<select name="document_type"><option value="contract">Contrato</option><option value="identification">Identificación</option><option value="resume">Currículum</option><option value="certificate">Constancia</option><option value="other">Otro</option></select></label>
        <label>Archivo<input accept="application/pdf,image/jpeg,image/png" name="file" required type="file" /></label>
        <button className="save-button" disabled={pending} type="submit"><Upload aria-hidden="true" size={16} />Subir</button>
        <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success ?? "PDF, JPG o PNG · máximo 3 MB"}</span>
      </form>

      {documents.length ? (
        <div className="hr-document-list">
          {documents.map((document) => (
            <DocumentRow document={document} key={document.id} />
          ))}
        </div>
      ) : (
        <div className="hr-document-empty"><FileText aria-hidden="true" size={22} /><span>Sin documentos asociados</span></div>
      )}
    </section>
  );
}

function DocumentRow({ document }: { document: HrDocument }) {
  const [state, action, pending] = useActionState(
    deleteHrDocument,
    initialHrActionState
  );

  return (
    <div className="hr-document-row">
      <span className="row-icon"><FileText aria-hidden="true" size={17} /></span>
      <div><strong>{document.file_name}</strong><span>{typeLabels[document.document_type] ?? document.document_type} · {formatSize(document.size_bytes)} · {formatDate(document.created_at)}</span>{state.error ? <small className="form-message error">{state.error}</small> : null}</div>
      {document.download_url ? <a aria-label={`Descargar ${document.file_name}`} href={document.download_url} rel="noreferrer" target="_blank"><Download aria-hidden="true" size={17} /></a> : null}
      <form action={action}>
        <input name="document_id" type="hidden" value={document.id} />
        <button aria-label={`Eliminar ${document.file_name}`} disabled={pending} type="submit"><Trash2 aria-hidden="true" size={16} /></button>
      </form>
    </div>
  );
}