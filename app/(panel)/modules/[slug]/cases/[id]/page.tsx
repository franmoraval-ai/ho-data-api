import { ArrowLeft, ExternalLink, FolderKanban, History, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageCases } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { CaseDetailsManager, type CaseRequirement, type EditableCaseFile } from "./case-details-manager";
import { CaseDocumentManager, type CaseDocument } from "./document-manager";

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

export default async function CaseFilePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");

  const { slug, id } = await params;
  if (slug !== "expedientes" || membership.isInternal || !canManageCases(membership.role) || !(await hasCompanyDashboardModule(membership.companyId, "expedientes"))) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data: caseFile } = await supabase
    .from("case_files")
    .select("id, contact_id, conversation_id, applicant_name, applicant_phone, process_type, status, priority, source, due_at, submitted_at, completed_at, notes, metadata, created_at, updated_at")
    .eq("id", id)
    .eq("company_id", membership.companyId)
    .maybeSingle();
  if (!caseFile) notFound();

  const [requirementResult, documentResult, eventResult] = await Promise.all([
    supabase
      .from("case_requirements")
      .select("id, requirement_key, label, required, status, review_note, received_at, position")
      .eq("case_file_id", caseFile.id)
      .eq("company_id", membership.companyId)
      .order("position", { ascending: true }),
    supabase
      .from("case_documents")
      .select("id, requirement_id, file_name, mime_type, size_bytes, storage_path, source, whatsapp_message_id, created_at")
      .eq("case_file_id", caseFile.id)
      .eq("company_id", membership.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("case_status_events")
      .select("id, from_status, to_status, note, created_at")
      .eq("case_file_id", caseFile.id)
      .eq("company_id", membership.companyId)
      .order("created_at", { ascending: false }),
  ]);
  for (const [area, error] of [
    ["requirements", requirementResult.error],
    ["documents", documentResult.error],
    ["status events", eventResult.error],
  ] as const) {
    if (error) console.error(`Case ${area} lookup failed`, { code: error.code, message: error.message });
  }

  const requirementLabels = new Map((requirementResult.data ?? []).map((requirement) => [requirement.id, requirement.label]));
  const documents = await Promise.all((documentResult.data ?? []).map(async (document) => {
    const { data } = await supabase.storage.from("case-documents").createSignedUrl(document.storage_path, 600);
    return {
      ...document,
      requirement_label: document.requirement_id ? requirementLabels.get(document.requirement_id) ?? null : null,
      download_url: data?.signedUrl ?? null,
    };
  }));
  const metadata = caseFile.metadata && typeof caseFile.metadata === "object" && !Array.isArray(caseFile.metadata)
    ? caseFile.metadata as Record<string, unknown>
    : {};
  const officialSources = Array.isArray(metadata.official_sources)
    ? metadata.official_sources.filter((source): source is string => typeof source === "string")
    : [];

  return (
    <div className="page-stack">
      <Link className="back-link" href="/modules/expedientes"><ArrowLeft aria-hidden="true" size={16} />Volver a expedientes</Link>
      <header className="page-header module-page-header"><div><p className="eyebrow">Expediente digital</p><h1>{caseFile.applicant_name}</h1><p>{processLabels[caseFile.process_type] ?? caseFile.process_type} · {caseFile.applicant_phone ?? "Sin teléfono"}</p></div><span className="module-page-icon"><FolderKanban aria-hidden="true" size={24} /></span></header>
      <section className="content-panel case-summary-panel">
        <div className="section-heading"><div><p className="eyebrow">Seguimiento</p><h2>Resumen completo</h2></div>{caseFile.conversation_id ? <Link className="table-action-button" href={`/conversations?conversation=${caseFile.conversation_id}`}><MessageSquareText aria-hidden="true" size={15} />Ver conversación</Link> : null}</div>
        <div className="detail-grid case-detail-grid">
          <div><span>Estado</span><strong>{statusLabels[caseFile.status] ?? caseFile.status}</strong></div>
          <div><span>Prioridad</span><strong>{priorityLabels[caseFile.priority] ?? caseFile.priority}</strong></div>
          <div><span>Origen</span><strong>{caseFile.source === "whatsapp" ? "WhatsApp" : "Manual"}</strong></div>
          <div><span>Ingreso</span><strong>{formatCaseDate(caseFile.created_at)}</strong></div>
          <div><span>Actualización</span><strong>{formatCaseDate(caseFile.updated_at)}</strong></div>
          <div><span>Fecha límite</span><strong>{caseFile.due_at ? formatCaseDate(caseFile.due_at) : "Sin fecha"}</strong></div>
          <div><span>Presentado</span><strong>{caseFile.submitted_at ? formatCaseDate(caseFile.submitted_at) : "Pendiente"}</strong></div>
          <div><span>Completado</span><strong>{caseFile.completed_at ? formatCaseDate(caseFile.completed_at) : "Pendiente"}</strong></div>
        </div>
        {officialSources.length ? <div className="case-source-links"><span>Fuentes asociadas</span>{officialSources.map((source) => <a href={source} key={source} rel="noreferrer" target="_blank">Abrir fuente oficial<ExternalLink aria-hidden="true" size={13} /></a>)}</div> : null}
      </section>
      <CaseDetailsManager caseFile={caseFile as EditableCaseFile} requirements={(requirementResult.data ?? []) as CaseRequirement[]} />
      <CaseDocumentManager caseFileId={caseFile.id} documents={documents as CaseDocument[]} requirements={(requirementResult.data ?? []).map((requirement) => ({ id: requirement.id, label: requirement.label, requirement_key: requirement.requirement_key }))} />
      <section className="content-panel case-history-panel">
        <div className="section-heading"><div><p className="eyebrow">Auditoría</p><h2>Historial de estados</h2></div><History aria-hidden="true" size={21} /></div>
        {eventResult.data?.length ? <ol className="case-history-list">{eventResult.data.map((event) => <li key={event.id}><span className="case-history-marker" /><div><strong>{event.from_status ? statusLabels[event.from_status] ?? event.from_status : "Inicio"} → {statusLabels[event.to_status] ?? event.to_status}</strong><time dateTime={event.created_at}>{formatCaseDate(event.created_at)}</time>{event.note ? <p>{event.note}</p> : null}</div></li>)}</ol> : <p className="case-empty-copy">Todavía no hay cambios de estado registrados.</p>}
      </section>
    </div>
  );
}

function formatCaseDate(value: string) {
  return new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}