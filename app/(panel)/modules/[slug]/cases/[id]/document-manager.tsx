"use client";

import { Download, FileText, ImageIcon, Trash2, Upload } from "lucide-react";
import { useActionState } from "react";

import { deleteCaseDocument, type CaseActionState, uploadCaseDocument } from "../../case-actions";

const initialState: CaseActionState = {};

export type CaseDocument = {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  source: string;
  whatsapp_message_id: string | null;
  requirement_label: string | null;
  download_url: string | null;
};

type DocumentRequirement = {
  id: string;
  label: string;
  requirement_key: string;
};

function formatSize(value: number) {
  return value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function CaseDocumentManager({ caseFileId, documents, requirements }: { caseFileId: string; documents: CaseDocument[]; requirements: DocumentRequirement[] }) {
  const [state, action, pending] = useActionState(uploadCaseDocument, initialState);

  return (
    <section className="content-panel hr-document-panel">
      <div className="section-heading"><div><p className="eyebrow">Archivos protegidos</p><h2>Documentos</h2></div><FileText aria-hidden="true" size={22} /></div>
      <form action={action} className="hr-document-upload">
        <input name="case_file_id" type="hidden" value={caseFileId} />
        <label>Archivo<input accept="application/pdf,image/jpeg,image/png,image/webp" name="file" required type="file" /></label>
        <label>Requisito<select defaultValue="" name="requirement_id"><option value="">Sin asignar</option>{requirements.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.label}</option>)}</select></label>
        <button className="save-button" disabled={pending} type="submit"><Upload aria-hidden="true" size={16} />Subir</button>
        <span className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success ?? "PDF, JPG, PNG o WEBP · máximo 10 MB"}</span>
      </form>
      {documents.length ? <div className="case-document-gallery">{documents.map((document) => <DocumentCard document={document} key={document.id} />)}</div> : <div className="hr-document-empty"><FileText aria-hidden="true" size={22} /><span>Sin documentos asociados</span></div>}
    </section>
  );
}

function DocumentCard({ document }: { document: CaseDocument }) {
  const [state, action, pending] = useActionState(deleteCaseDocument, initialState);
  const createdAt = new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(document.created_at));
  const isImage = document.mime_type.startsWith("image/");

  return (
    <article className="case-document-card">
      {document.download_url && isImage ? (
        <a
          aria-label={`Ver ${document.file_name}`}
          className="case-document-preview"
          href={document.download_url}
          rel="noreferrer"
          style={{ backgroundImage: `url(${JSON.stringify(document.download_url)})` }}
          target="_blank"
        ><span className="sr-only">Abrir imagen completa</span></a>
      ) : (
        <span className="case-document-preview file"><FileText aria-hidden="true" size={36} /></span>
      )}
      <div className="case-document-body">
        <div className="case-document-title"><span className="row-icon">{isImage ? <ImageIcon aria-hidden="true" size={16} /> : <FileText aria-hidden="true" size={16} />}</span><strong title={document.file_name}>{document.file_name}</strong></div>
        <span>{formatSize(document.size_bytes)} · <time dateTime={document.created_at} suppressHydrationWarning>{createdAt}</time></span>
        <span>{document.requirement_label ?? "Sin requisito asignado"}</span>
        <span>{document.source === "whatsapp" ? "Recibido por WhatsApp" : "Carga manual"}</span>
        {document.whatsapp_message_id ? <code title={document.whatsapp_message_id}>Mensaje …{document.whatsapp_message_id.slice(-12)}</code> : null}
        {state.error ? <small className="form-message error">{state.error}</small> : null}
      </div>
      <div className="case-document-actions">
        {document.download_url ? <a aria-label={`Descargar ${document.file_name}`} href={document.download_url} rel="noreferrer" target="_blank"><Download aria-hidden="true" size={17} /></a> : null}
        <form
          action={action}
          onSubmit={(event) => {
            if (!window.confirm(`¿Eliminar definitivamente ${document.file_name}?`)) event.preventDefault();
          }}
        ><input name="document_id" type="hidden" value={document.id} /><button aria-label={`Eliminar ${document.file_name}`} disabled={pending} type="submit"><Trash2 aria-hidden="true" size={16} /></button></form>
      </div>
    </article>
  );
}