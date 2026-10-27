"use client";

import {
  BriefcaseBusiness, CalendarClock, Check, ChevronRight, CirclePlus, Clock3, Download, FileQuestion, FileText,
  Settings2, Trash2, UserRoundPlus, UsersRound, X,
} from "lucide-react";
import Image from "next/image";
import { useActionState, useState } from "react";
import { isRecruitmentJobAcceptingApplications, isRecruitmentJobHistorical, recruitmentJobStatusLabel } from "@/lib/recruitment/job-status";
import {
  analyzeRecruitmentConversationDocuments, assignConversationRecruitmentDocument, changeApplicationStage, classifyRecruitmentCandidateDocument, createCandidateApplication, createRecruitmentFollowup,
  createRecruitmentJob, createRecruitmentStage, changeRecruitmentJobStatus, deleteRecruitmentCandidate,
  deleteRecruitmentJob, scheduleRecruitmentInterview, rescheduleRecruitmentInterview, cancelRecruitmentInterview, updateRecruitmentCandidateName, assignRecruitmentApplication,
  type RecruitmentActionState,
} from "./recruitment-actions";

export type RecruitmentStage = {
  id: string; name: string; category: string; color: string; position: number;
};
export type RecruitmentJob = {
  id: string; title: string; department: string | null; location: string | null;
  employment_type: string; description: string | null; requirements: string | null;
  status: string; openings_count: number; closes_at: string | null; created_at: string;
};
export type RecruitmentCandidate = {
  id: string; first_name: string; last_name: string | null; phone: string | null;
  email: string | null; province: string | null; source: string; status: string;
  canton: string | null; district: string | null; preferred_schedule: string | null;
  transportation: string | null; driver_license: string | null; weekend_availability: string | null;
  experience_summary: string | null; availability: string | null;
  profile_completion_percentage: number;
};
export type RecruitmentApplication = {
  id: string; candidate_id: string; job_id: string; stage_id: string;
  applied_at: string; updated_at: string; priority: string; next_followup_at: string | null;
  interview_at: string | null; score: number | null; notes: string | null; assigned_to: string | null;
};
export type RecruitmentInterview = {
  id: string; application_id: string; scheduled_at: string; status: string; location: string | null; duration_minutes: number;
};
export type RecruitmentFollowup = {
  id: string; application_id: string; due_at: string; status: string; note: string | null;
};
export type RecruitmentDocumentRequirement = {
  id: string; application_id: string; document_kind: string; label: string;
  position: number; required: boolean; status: string; received_at: string | null;
};
export type RecruitmentCandidateDocument = {
  id: string; application_id: string; requirement_id: string | null; document_kind: string | null;
  classification_status: string; file_name: string; mime_type: string; size_bytes: number;
  source: string; created_at: string; download_url: string | null; persisted?: boolean; source_message_id?: string;
};
export type RecruitmentStageHistory = {
  id: string; application_id: string; from_stage_id: string | null; to_stage_id: string; note: string | null; created_at: string;
};
export type RecruitmentAssignee = { user_id: string; email: string; display_name: string | null; role: string; active: boolean };

type View = "pipeline" | "tasks" | "jobs" | "talent" | "agenda" | "settings";
type Composer = "candidate" | "job" | null;
const initialState: RecruitmentActionState = {};

export function RecruitmentWorkspace({ canManage, stages, jobs, candidates, applications, interviews, followups, requirements, documents, stageHistory, assignees }: {
  canManage: boolean;
  stages: RecruitmentStage[];
  jobs: RecruitmentJob[];
  candidates: RecruitmentCandidate[];
  applications: RecruitmentApplication[];
  interviews: RecruitmentInterview[];
  followups: RecruitmentFollowup[];
  requirements: RecruitmentDocumentRequirement[];
  documents: RecruitmentCandidateDocument[];
  stageHistory: RecruitmentStageHistory[];
  assignees: RecruitmentAssignee[];
}) {
  const [view, setView] = useState<View>("pipeline");
  const [composer, setComposer] = useState<Composer>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showJobHistory, setShowJobHistory] = useState(false);
  const [jobState, jobAction, jobPending] = useActionState(createRecruitmentJob, initialState);
  const [candidateState, candidateAction, candidatePending] = useActionState(createCandidateApplication, initialState);
  const [stageState, stageAction, stagePending] = useActionState(changeApplicationStage, initialState);
  const [interviewState, interviewAction, interviewPending] = useActionState(scheduleRecruitmentInterview, initialState);
  const [followupState, followupAction, followupPending] = useActionState(createRecruitmentFollowup, initialState);
  const [customStageState, customStageAction, customStagePending] = useActionState(createRecruitmentStage, initialState);
  const [nameState, nameAction, namePending] = useActionState(updateRecruitmentCandidateName, initialState);
  const [assignmentState, assignmentAction, assignmentPending] = useActionState(assignRecruitmentApplication, initialState);

  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const assigneeById = new Map(assignees.map((member) => [member.user_id, member]));
  const selected = applications.find((application) => application.id === selectedId) ?? null;
  const selectedJob = jobs.find((job) => job.id === selectedJobId) ?? null;
  const activeJobs = jobs.filter((job) => isRecruitmentJobAcceptingApplications(job));
  const currentJobs = jobs.filter((job) => !isRecruitmentJobHistorical(job));
  const historicalJobs = jobs.filter((job) => isRecruitmentJobHistorical(job));
  const today = new Date().toISOString().slice(0, 10);
  const upcomingInterviews = interviews.filter((interview) => interview.status === "scheduled" && new Date(interview.scheduled_at) >= new Date());
  const pendingFollowups = followups.filter((followup) => followup.status === "pending");
  const actionItems = buildActionItems({ applications, candidates: candidateById, stages, requirements, interviews, followups });

  return (
    <section className="ats-shell">
      <div className="ats-summary-strip">
        <Summary icon={<BriefcaseBusiness size={17} />} value={activeJobs.length} label="Vacantes activas" />
        <Summary icon={<UsersRound size={17} />} value={applications.length} label="Postulaciones" />
        <Summary icon={<CalendarClock size={17} />} value={upcomingInterviews.filter((item) => item.scheduled_at.slice(0, 10) === today).length} label="Entrevistas hoy" />
        <Summary icon={<Clock3 size={17} />} value={pendingFollowups.filter((item) => item.due_at <= new Date().toISOString()).length} label="Seguimientos vencidos" alert />
      </div>

      <div className="ats-toolbar">
        <nav className="ats-tabs" aria-label="Vistas de reclutamiento">
          <Tab active={view === "pipeline"} onClick={() => setView("pipeline")}>Pipeline</Tab>
          <Tab active={view === "tasks"} onClick={() => setView("tasks")}>Pendientes {actionItems.length ? <span className="ats-tab-count">{actionItems.length}</span> : null}</Tab>
          <Tab active={view === "jobs"} onClick={() => setView("jobs")}>Vacantes</Tab>
          <Tab active={view === "talent"} onClick={() => setView("talent")}>Talento</Tab>
          <Tab active={view === "agenda"} onClick={() => setView("agenda")}>Agenda</Tab>
          {canManage && <Tab active={view === "settings"} onClick={() => setView("settings")} icon={<Settings2 size={14} />}>Etapas</Tab>}
        </nav>
        {canManage && <div className="ats-toolbar-actions">
          <button className="secondary-button" type="button" onClick={() => setComposer("job")}><CirclePlus size={15} /> Vacante</button>
          <button className="save-button" type="button" onClick={() => setComposer("candidate")}><UserRoundPlus size={15} /> Postulación</button>
        </div>}
      </div>

      {view === "pipeline" && <div className="ats-pipeline">
        {stages.map((stage) => {
          const rows = applications.filter((application) => application.stage_id === stage.id);
          return <section className="ats-stage" key={stage.id}>
            <header><span className={`ats-stage-dot ${stage.color}`} /><strong>{stage.name}</strong><small>{rows.length}</small></header>
            <div className="ats-stage-list">
              {rows.map((application) => {
                const candidate = candidateById.get(application.candidate_id);
                const job = jobById.get(application.job_id);
                return <button className="ats-application-card" type="button" key={application.id} onClick={() => setSelectedId(application.id)}>
                  <span className="ats-source">{sourceLabel(candidate?.source)}</span>
                  <strong>{fullName(candidate)}</strong>
                  <span>{job?.title ?? "Vacante"}</span>
                  <span className="ats-assignee">{application.assigned_to ? `RR. HH.: ${assigneeById.get(application.assigned_to)?.display_name || assigneeById.get(application.assigned_to)?.email || "Asignado"}` : "Sin responsable"}</span>
                  <footer><span>{candidate?.profile_completion_percentage ?? 0}% perfil</span><ChevronRight size={14} /></footer>
                </button>;
              })}
              {!rows.length && <p className="ats-column-empty">Sin postulaciones</p>}
            </div>
          </section>;
        })}
      </div>}

      {view === "tasks" && <DataView title="Pendientes de RR. HH." empty="Todo está al día.">
        {actionItems.map((item) => <button className="ats-data-row ats-task-row" key={item.id} type="button" onClick={() => setSelectedId(item.applicationId)}>
          <div><strong>{fullName(candidateById.get(item.candidateId))}</strong><span>{item.detail}</span></div>
          <span className={`ats-task-priority ${item.priority}`}>{item.priority === "urgent" ? "Atención hoy" : item.priority === "high" ? "Requiere revisión" : "Pendiente"}</span>
          <span>{item.label} <ChevronRight size={14} /></span>
        </button>)}
      </DataView>}

      {view === "jobs" && <>
        <div className="ats-toolbar-actions" role="group" aria-label="Filtrar vacantes">
          <button type="button" className={!showJobHistory ? "save-button" : "secondary-button"} onClick={() => setShowJobHistory(false)}>Vigentes ({currentJobs.length})</button>
          <button type="button" className={showJobHistory ? "save-button" : "secondary-button"} onClick={() => setShowJobHistory(true)}>Historial ({historicalJobs.length})</button>
        </div>
        <DataView title={showJobHistory ? "Historial de vacantes" : "Vacantes vigentes"} empty={showJobHistory ? "No hay vacantes cerradas o vencidas." : "No hay vacantes vigentes."}>
        {(showJobHistory ? historicalJobs : currentJobs).map((job) => <button className="ats-data-row ats-job-row" type="button" key={job.id} onClick={() => setSelectedJobId(job.id)}>
          <div><strong>{job.title}</strong><span>{[job.department, job.location].filter(Boolean).join(" · ") || "Sin ubicación"}</span></div>
          <span className={`ats-status ${job.status}`}>{recruitmentJobStatusLabel(job)}</span>
          <span className="ats-job-row-count">{job.openings_count} {job.openings_count === 1 ? "plaza" : "plazas"} · {applications.filter((item) => item.job_id === job.id).length} postulaciones <ChevronRight size={14} /></span>
        </button>)}
        </DataView>
      </>}

      {view === "talent" && <DataView title="Banco de talento" empty="No hay perfiles registrados.">
        {candidates.map((candidate) => <article className="ats-data-row ats-talent-row" key={candidate.id}>
          <div><strong>{fullName(candidate)}</strong><span>{candidate.phone ?? candidate.email ?? "Sin contacto"}</span></div>
          <span>{candidate.province ?? "Ubicación pendiente"}</span>
          <span>{candidate.profile_completion_percentage}% completo</span>
          {canManage && <DeleteRecordForm action={deleteRecruitmentCandidate} id={candidate.id} field="candidate_id" compact label={`Eliminar definitivamente a ${fullName(candidate)}`} confirmation={`Se eliminarán definitivamente ${fullName(candidate)}, todas sus postulaciones y documentos. Esta acción no se puede deshacer. ¿Continuar?`} />}
        </article>)}
      </DataView>}

      {view === "agenda" && <div className="ats-agenda-grid">
        <DataView title="Entrevistas" empty="No hay entrevistas programadas.">
          {upcomingInterviews.map((interview) => <AgendaRow key={interview.id} date={interview.scheduled_at} applicationId={interview.application_id} applications={applications} candidates={candidateById} detail={interview.location ?? "Ubicación por confirmar"} />)}
        </DataView>
        <DataView title="Seguimientos" empty="No hay seguimientos pendientes.">
          {pendingFollowups.map((followup) => <AgendaRow key={followup.id} date={followup.due_at} applicationId={followup.application_id} applications={applications} candidates={candidateById} detail={followup.note ?? "Seguimiento"} />)}
        </DataView>
      </div>}

      {view === "settings" && canManage && <DataView title="Etapas del proceso" empty="No hay etapas configuradas.">
        {stages.map((stage) => <article className="ats-data-row" key={stage.id}><div><strong>{stage.name}</strong><span>{stage.category}</span></div><span className={`ats-stage-dot ${stage.color}`} /><span>Orden {stage.position}</span></article>)}
        <form action={customStageAction} className="ats-inline-form">
          <input name="name" placeholder="Nueva etapa" required />
          <select name="category" defaultValue="screening"><option value="screening">Preselección</option><option value="interview">Entrevista</option><option value="offer">Oferta</option><option value="rejected">Descartado</option></select>
          <select name="color" defaultValue="cyan"><option value="cyan">Cian</option><option value="green">Verde</option><option value="amber">Ámbar</option><option value="red">Rojo</option><option value="violet">Violeta</option><option value="gray">Gris</option></select>
          <button className="save-button" disabled={customStagePending}>Agregar</button>
          <ActionMessage state={customStageState} />
        </form>
      </DataView>}

      {composer && <div className="ats-overlay" onMouseDown={() => setComposer(null)}>
        <aside className="ats-drawer" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><p className="eyebrow">Nuevo registro</p><h2>{composer === "job" ? "Publicar vacante" : "Crear postulación"}</h2></div><button className="icon-button" onClick={() => setComposer(null)} aria-label="Cerrar"><X size={18} /></button></header>
          {composer === "job" ? <JobForm action={jobAction} pending={jobPending} state={jobState} /> : <CandidateForm action={candidateAction} pending={candidatePending} state={candidateState} jobs={activeJobs} />}
        </aside>
      </div>}

      {selectedJob && <div className="ats-overlay" onMouseDown={() => setSelectedJobId(null)}>
        <aside className="ats-drawer" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><p className="eyebrow">Detalle de vacante</p><h2>{selectedJob.title}</h2><span>{selectedJob.department ?? "Sin departamento"}</span></div><button className="icon-button" onClick={() => setSelectedJobId(null)} aria-label="Cerrar"><X size={18} /></button></header>
          <JobDetail job={selectedJob} applications={applications.filter((item) => item.job_id === selectedJob.id).length} />
          {canManage && <JobLifecycleForm key={selectedJob.id} job={selectedJob} />}
          {canManage && <DeleteRecordForm action={deleteRecruitmentJob} id={selectedJob.id} field="job_id" label="Eliminar vacante definitivamente" confirmation={`Se eliminarán definitivamente la vacante ${selectedJob.title}, sus postulaciones y documentos. Los perfiles del banco de talento se conservarán. ¿Continuar?`} />}
        </aside>
      </div>}

      {selected && <div className="ats-overlay" onMouseDown={() => setSelectedId(null)}>
        <aside className="ats-drawer" onMouseDown={(event) => event.stopPropagation()}>
          <header><div><p className="eyebrow">Expediente de talento</p><h2>{fullName(candidateById.get(selected.candidate_id))}</h2><span>{jobById.get(selected.job_id)?.title}</span></div><button className="icon-button" onClick={() => setSelectedId(null)} aria-label="Cerrar"><X size={18} /></button></header>
          <CandidateDetail candidate={candidateById.get(selected.candidate_id)} />
          {canManage && <DrawerForm title="Responsable de RR. HH." action={assignmentAction} pending={assignmentPending} state={assignmentState}>
            <input type="hidden" name="application_id" value={selected.id} />
            <select name="assigned_to" defaultValue={selected.assigned_to ?? ""}><option value="">Sin asignar</option>{assignees.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name || member.email}</option>)}</select>
          </DrawerForm>}
          {canManage && candidateById.get(selected.candidate_id) && <DrawerForm title="Editar nombre del postulante" action={nameAction} pending={namePending} state={nameState}>
            <input type="hidden" name="candidate_id" value={selected.candidate_id} />
            <div className="ats-form-pair">
              <label>Nombre<input name="first_name" defaultValue={candidateById.get(selected.candidate_id)?.first_name ?? ""} required /></label>
              <label>Apellidos<input name="last_name" defaultValue={candidateById.get(selected.candidate_id)?.last_name ?? ""} /></label>
            </div>
          </DrawerForm>}
          {selected.notes ? <section className="ats-drawer-form ats-candidate-observations"><h3>Observaciones del postulante</h3><p>{selected.notes}</p></section> : null}
          <DocumentChecklist
            canManage={canManage}
            documents={documents.filter((item) => item.application_id === selected.id)}
            requirements={requirements.filter((item) => item.application_id === selected.id)}
          />
          <ApplicationTimeline
            applicationId={selected.id}
            documents={documents.filter((item) => item.application_id === selected.id)}
            followups={followups.filter((item) => item.application_id === selected.id)}
            history={stageHistory.filter((item) => item.application_id === selected.id)}
            interviews={interviews.filter((item) => item.application_id === selected.id)}
            stages={stages}
          />
          {canManage && <>
            <DrawerForm title="Cambiar etapa" action={stageAction} pending={stagePending} state={stageState}>
              <input type="hidden" name="application_id" value={selected.id} />
              <select name="stage_id" defaultValue={selected.stage_id}>{stages.map((stage) => <option value={stage.id} key={stage.id}>{stage.name}</option>)}</select>
              <textarea name="note" placeholder="Motivo obligatorio al descartar o retirar" rows={2} />
              <label>Fecha de ingreso (obligatoria al contratar)<input name="hire_date" type="date" /></label>
            </DrawerForm>
            {upcomingInterviews.filter((interview) => interview.application_id === selected.id).map((interview) => <InterviewManagement key={interview.id} interview={interview} />)}
            {upcomingInterviews.every((interview) => interview.application_id !== selected.id) && <DrawerForm title="Programar entrevista" action={interviewAction} pending={interviewPending} state={interviewState}>
              <input type="hidden" name="application_id" value={selected.id} />
              <input type="datetime-local" name="scheduled_at" required />
              <div className="ats-form-pair"><input type="number" name="duration_minutes" defaultValue="30" min="10" max="480" /><input name="location" placeholder="Lugar o enlace" /></div>
            </DrawerForm>}
            <DrawerForm title="Crear seguimiento" action={followupAction} pending={followupPending} state={followupState}>
              <input type="hidden" name="application_id" value={selected.id} />
              <input type="datetime-local" name="due_at" required />
              <input name="note" placeholder="Motivo" />
            </DrawerForm>
            <DeleteRecordForm action={deleteRecruitmentCandidate} id={selected.candidate_id} field="candidate_id" label="Eliminar postulante definitivamente" confirmation={`Se eliminarán definitivamente ${fullName(candidateById.get(selected.candidate_id))}, todas sus postulaciones y documentos. Esta acción no se puede deshacer. ¿Continuar?`} />
          </>}
        </aside>
      </div>}
    </section>
  );
}

function Summary({ icon, value, label, alert = false }: { icon: React.ReactNode; value: number; label: string; alert?: boolean }) {
  return <div className={`ats-summary ${alert && value ? "alert" : ""}`}><span>{icon}</span><strong>{value}</strong><small>{label}</small></div>;
}
function Tab({ active, onClick, children, icon }: { active: boolean; onClick: () => void; children: React.ReactNode; icon?: React.ReactNode }) {
  return <button type="button" className={active ? "active" : ""} onClick={onClick}>{icon}{children}</button>;
}
function DataView({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const rows = Array.isArray(children) ? children.length : children ? 1 : 0;
  return <section className="ats-data-view"><header><h2>{title}</h2></header><div className="ats-data-list">{rows ? children : <p className="ats-empty">{empty}</p>}</div></section>;
}
function AgendaRow({ date, applicationId, applications, candidates, detail }: { date: string; applicationId: string; applications: RecruitmentApplication[]; candidates: Map<string, RecruitmentCandidate>; detail: string }) {
  const application = applications.find((item) => item.id === applicationId);
  const candidate = application ? candidates.get(application.candidate_id) : undefined;
  return <article className="ats-agenda-row"><time>{formatDate(date)}</time><div><strong>{fullName(candidate)}</strong><span>{detail}</span></div></article>;
}
function CandidateDetail({ candidate }: { candidate?: RecruitmentCandidate }) {
  if (!candidate) return null;
  return <div className="ats-profile-summary">
    <ProfileValue label="Teléfono" value={candidate.phone} />
    <ProfileValue label="Correo" value={candidate.email} />
    <ProfileValue label="Ubicación" value={[candidate.province, candidate.canton, candidate.district].filter(Boolean).join(" · ")} />
    <ProfileValue label="Horario" value={candidate.preferred_schedule} />
    <ProfileValue label="Transporte" value={candidate.transportation} />
    <ProfileValue label="Licencia" value={candidate.driver_license ?? "No indicada"} />
    <ProfileValue label="Fines de semana" value={candidate.weekend_availability} />
    <ProfileValue label="Disponibilidad" value={candidate.availability} />
    <ProfileValue label="Expediente" value={`${candidate.profile_completion_percentage}%`} />
  </div>;
}
function ProfileValue({ label, value }: { label: string; value?: string | null }) {
  return <div><span>{label}</span><strong>{value || "Pendiente"}</strong></div>;
}
function buildActionItems({ applications, candidates, stages, requirements, interviews, followups }: {
  applications: RecruitmentApplication[]; candidates: Map<string, RecruitmentCandidate>; stages: RecruitmentStage[]; requirements: RecruitmentDocumentRequirement[]; interviews: RecruitmentInterview[]; followups: RecruitmentFollowup[];
}): Array<{ id: string; applicationId: string; candidateId: string; detail: string; label: string; priority: "urgent" | "high" | "normal" }> {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const items: Array<{ id: string; applicationId: string; candidateId: string; detail: string; label: string; priority: "urgent" | "high" | "normal" }> = [];
  for (const application of applications) {
    const candidate = candidates.get(application.candidate_id);
    const stage = stages.find((item) => item.id === application.stage_id);
    const itemBase = { applicationId: application.id, candidateId: application.candidate_id, detail: candidate?.phone ?? candidate?.email ?? "Sin contacto" };
    const due = followups.find((item) => item.application_id === application.id && new Date(item.due_at).getTime() <= now);
    if (due) { items.push({ ...itemBase, id: `followup-${due.id}`, label: "Seguimiento vencido", priority: "urgent" }); continue; }
    const interview = interviews.find((item) => item.application_id === application.id && item.status === "scheduled" && new Date(item.scheduled_at).getTime() >= now);
    if (interview && new Date(interview.scheduled_at).getTime() - now <= day) { items.push({ ...itemBase, id: `interview-${interview.id}`, label: "Entrevista próxima", priority: "urgent" }); continue; }
    const missing = requirements.filter((item) => item.application_id === application.id && item.required && item.status !== "received");
    if (missing.length) { items.push({ ...itemBase, id: `documents-${application.id}`, label: `${missing.length} documento${missing.length === 1 ? "" : "s"} faltante${missing.length === 1 ? "" : "s"}`, priority: "high" }); continue; }
    if (stage?.category === "screening" || stage?.category === "interview") items.push({ ...itemBase, id: `review-${application.id}`, label: `Revisar: ${stage.name}`, priority: "normal" });
  }
  const order = { urgent: 0, high: 1, normal: 2 };
  return items.sort((a, b) => order[a.priority] - order[b.priority]);
}
function ApplicationTimeline({ applicationId, documents, followups, history, interviews, stages }: {
  applicationId: string; documents: RecruitmentCandidateDocument[]; followups: RecruitmentFollowup[]; history: RecruitmentStageHistory[]; interviews: RecruitmentInterview[]; stages: RecruitmentStage[];
}) {
  const stageName = (id: string | null) => stages.find((stage) => stage.id === id)?.name ?? "Etapa inicial";
  const events = [
    ...history.map((item) => ({ id: `stage-${item.id}`, at: item.created_at, label: `Etapa: ${stageName(item.to_stage_id)}`, detail: item.note || (item.from_stage_id ? `Desde ${stageName(item.from_stage_id)}` : "Postulación creada") })),
    ...interviews.map((item) => ({ id: `interview-${item.id}`, at: item.scheduled_at, label: item.status === "cancelled" ? "Entrevista cancelada" : "Entrevista programada", detail: item.location || "Lugar por confirmar" })),
    ...followups.map((item) => ({ id: `followup-${item.id}`, at: item.due_at, label: item.status === "pending" ? "Seguimiento pendiente" : "Seguimiento", detail: item.note || "Sin nota" })),
    ...documents.map((item) => ({ id: `document-${item.id}`, at: item.created_at, label: "Archivo recibido", detail: `${item.file_name}${item.source === "whatsapp" ? " · WhatsApp" : ""}` })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  if (!events.length) return null;
  return <section className="ats-drawer-form ats-activity"><h3>Historial del expediente</h3><div className="ats-activity-list">
    {events.slice(0, 50).map((event) => <article key={event.id}><time>{formatDate(event.at)}</time><strong>{event.label}</strong><span>{event.detail}</span></article>)}
  </div></section>;
}
function DocumentChecklist({ canManage, documents, requirements }: {
  canManage: boolean;
  documents: RecruitmentCandidateDocument[];
  requirements: RecruitmentDocumentRequirement[];
}) {
  if (!requirements.length && !documents.length) return <section className="ats-drawer-form"><h3>Documentos</h3><p className="ats-column-empty">Se solicitarán al avanzar a preselección.</p></section>;
  const unclassified = documents.filter((document) => document.persisted !== false && document.classification_status === "unclassified");
  const conversationFiles = documents.filter((document) => document.persisted === false);
  return <section className="ats-drawer-form"><h3>Documentos</h3>{requirements.length ? <div className="ats-document-list">
    {requirements.map((requirement) => <div key={requirement.id} className={requirement.status === "received" ? "received" : "pending"}>
      {requirement.status === "received" ? <Check size={15} /> : <FileText size={15} />}
      <span>{requirement.label}</span>
      <small>{requirement.status === "received" ? "Recibido" : "Pendiente"}</small>
    </div>)}
  </div> : <p className="ats-document-note">Estos archivos ya están en el expediente. Podrás clasificarlos al avanzar a preselección.</p>}{documents.length ? <div className="ats-candidate-documents">
    <strong>Archivos recibidos</strong>
    {documents.map((document) => <article className={document.classification_status === "unclassified" ? "unclassified" : "classified"} key={document.id}>
      {document.download_url && document.mime_type.startsWith("image/") ? <a className="ats-document-thumbnail" href={document.download_url} rel="noreferrer" target="_blank" title={`Ver ${document.file_name}`}><Image alt={document.file_name} height={48} src={document.download_url} unoptimized width={48} /></a> : <span>{document.classification_status === "unclassified" ? <FileQuestion size={16} /> : <FileText size={16} />}</span>}
      <div><strong title={document.file_name}>{document.file_name}</strong><small>{document.persisted === false ? "Desde conversación de WhatsApp" : document.classification_status === "unclassified" ? "Sin identificar" : requirements.find((item) => item.id === document.requirement_id)?.label ?? "Clasificado"}</small></div>
      {document.download_url ? <a aria-label={`Descargar ${document.file_name}`} className="ats-document-download" href={document.download_url} rel="noreferrer" target="_blank"><Download size={15} /></a> : null}
      {canManage && requirements.length > 0 && document.persisted !== false && document.classification_status === "unclassified" ? <DocumentClassificationForm documentId={document.id} requirements={requirements} /> : null}
      {canManage && requirements.length > 0 && document.persisted === false && document.source_message_id ? <ConversationDocumentClassificationForm applicationId={document.application_id} messageId={document.source_message_id} requirements={requirements} /> : null}
    </article>)}
  </div> : null}{canManage && conversationFiles.length ? <AnalyzeConversationDocumentsForm applicationId={conversationFiles[0].application_id} /> : null}{requirements.length > 0 && unclassified.length ? <p className="ats-document-warning">{unclassified.length} {unclassified.length === 1 ? "archivo necesita" : "archivos necesitan"} clasificación manual.</p> : null}</section>;
}
function AnalyzeConversationDocumentsForm({ applicationId }: { applicationId: string }) {
  const [state, action, pending] = useActionState(analyzeRecruitmentConversationDocuments, initialState);
  return <form action={action} className="ats-document-analyzer">
    <input name="application_id" type="hidden" value={applicationId} />
    <button disabled={pending} type="submit">{pending ? "Analizando imágenes..." : "Analizar archivos de WhatsApp"}</button>
    <ActionMessage state={state} />
  </form>;
}
function ConversationDocumentClassificationForm({ applicationId, messageId, requirements }: { applicationId: string; messageId: string; requirements: RecruitmentDocumentRequirement[] }) {
  const [state, action, pending] = useActionState(assignConversationRecruitmentDocument, initialState);
  return <form action={action} className="ats-document-classifier">
    <input name="application_id" type="hidden" value={applicationId} />
    <input name="message_id" type="hidden" value={messageId} />
    <select aria-label="Tipo de documento" name="requirement_id" required defaultValue=""><option value="" disabled>Asignar tipo</option>{requirements.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.label}</option>)}</select>
    <button disabled={pending} type="submit">{pending ? "..." : "Asignar"}</button>
    <ActionMessage state={state} />
  </form>;
}
function DocumentClassificationForm({ documentId, requirements }: { documentId: string; requirements: RecruitmentDocumentRequirement[] }) {
  const [state, action, pending] = useActionState(classifyRecruitmentCandidateDocument, initialState);
  return <form action={action} className="ats-document-classifier">
    <input name="document_id" type="hidden" value={documentId} />
    <select aria-label="Tipo de documento" name="requirement_id" required defaultValue=""><option value="" disabled>Asignar tipo</option>{requirements.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.label}</option>)}</select>
    <button disabled={pending} type="submit">{pending ? "..." : "Asignar"}</button>
    <ActionMessage state={state} />
  </form>;
}
function JobDetail({ job, applications }: { job: RecruitmentJob; applications: number }) {
  return <>
    <div className="ats-profile-summary">
      <ProfileValue label="Ubicación" value={job.location} />
      <ProfileValue label="Jornada" value={employmentTypeLabel(job.employment_type)} />
      <ProfileValue label="Plazas" value={String(job.openings_count)} />
      <ProfileValue label="Postulaciones" value={String(applications)} />
      <ProfileValue label="Cierre" value={job.closes_at ? formatDateOnly(job.closes_at) : "Sin fecha"} />
      <ProfileValue label="Estado" value={recruitmentJobStatusLabel(job)} />
    </div>
    <section className="ats-job-detail"><h3>Descripción del puesto</h3><p>{job.description || "Sin descripción."}</p></section>
    <section className="ats-job-detail"><h3>Requisitos</h3><p>{job.requirements || "Sin requisitos registrados."}</p></section>
  </>;
}
function JobLifecycleForm({ job }: { job: RecruitmentJob }) {
  const [state, formAction, pending] = useActionState(changeRecruitmentJobStatus, initialState);
  const closing = job.status !== "closed";
  const hasExpiredDeadline = !!job.closes_at && Date.parse(job.closes_at) <= Date.now();
  return <form action={formAction} className="ats-drawer-form" onSubmit={(event) => {
    if (closing && !window.confirm("¿Cerrar la vacante " + job.title + "? Dejará de recibir postulaciones nuevas y conservará todo su historial.")) {
      event.preventDefault();
    }
  }}>
    <h3>{closing ? "Finalizar proceso de contratación" : "Reactivar vacante"}</h3>
    <p>{closing
      ? "Cerrá esta vacante cuando sus plazas estén cubiertas. Se guardarán las postulaciones, documentos y expedientes laborales."
      : hasExpiredDeadline
        ? "La vacante volverá a publicarse sin la fecha límite vencida. Podés cerrarla nuevamente cuando completes las plazas."
        : "La vacante volverá a aparecer en la lista vigente y aceptará nuevas postulaciones."}</p>
    <input type="hidden" name="job_id" value={job.id} />
    <input type="hidden" name="status" value={closing ? "closed" : "published"} />
    <button className="save-button" type="submit" disabled={pending}>
      {pending ? "Guardando..." : closing ? "Cerrar vacante cubierta" : "Reabrir vacante"}
    </button>
    <ActionMessage state={state} />
  </form>;
}
function DeleteRecordForm({ action, id, field, label, confirmation, compact = false }: {
  action: (state: RecruitmentActionState, payload: FormData) => Promise<RecruitmentActionState>;
  id: string; field: "job_id" | "candidate_id"; label: string; confirmation: string; compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);
  return <form action={formAction} className={compact ? "ats-row-delete" : "ats-danger-form"} onSubmit={(event) => {
    if (!window.confirm(confirmation)) event.preventDefault();
  }}>
    <input type="hidden" name={field} value={id} />
    <button type="submit" disabled={pending} title={label}><Trash2 aria-hidden="true" size={15} />{compact ? <span className="sr-only">{label}</span> : label}</button>
    {!compact && <ActionMessage state={state} />}
  </form>;
}
function DrawerForm({ title, action, pending, state, children }: { title: string; action: (payload: FormData) => void; pending: boolean; state: RecruitmentActionState; children: React.ReactNode }) {
  return <form action={action} className="ats-drawer-form"><h3>{title}</h3>{children}<button className="save-button" disabled={pending}>Guardar</button><ActionMessage state={state} /></form>;
}
function InterviewManagement({ interview }: { interview: RecruitmentInterview }) {
  const [rescheduleState, rescheduleAction, reschedulePending] = useActionState(rescheduleRecruitmentInterview, initialState);
  const [cancelState, cancelAction, cancelPending] = useActionState(cancelRecruitmentInterview, initialState);
  const localDate = new Date(new Date(interview.scheduled_at).getTime() - 6 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return <div className="ats-drawer-form">
    <h3>Entrevista programada</h3>
    <form action={rescheduleAction}>
      <input type="hidden" name="application_id" value={interview.application_id} />
      <input type="hidden" name="interview_id" value={interview.id} />
      <label>Fecha y hora (Costa Rica)<input type="datetime-local" name="scheduled_at" defaultValue={localDate} required /></label>
      <div className="ats-form-pair"><input type="number" name="duration_minutes" defaultValue={interview.duration_minutes} min="10" max="480" /><input name="location" defaultValue={interview.location ?? ""} placeholder="Lugar o enlace" /></div>
      <button className="save-button" disabled={reschedulePending}>Reprogramar y avisar</button><ActionMessage state={rescheduleState} />
    </form>
    <form action={cancelAction} onSubmit={(event) => { if (!window.confirm("¿Cancelar la entrevista y avisar al postulante?")) event.preventDefault(); }}>
      <input type="hidden" name="application_id" value={interview.application_id} />
      <input type="hidden" name="interview_id" value={interview.id} />
      <button type="submit" disabled={cancelPending}>Cancelar entrevista</button><ActionMessage state={cancelState} />
    </form>
  </div>;
}
function JobForm({ action, pending, state }: { action: (payload: FormData) => void; pending: boolean; state: RecruitmentActionState }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
  return <form action={action} className="ats-main-form">
    <label>Nombre del puesto<input name="title" placeholder="Ej. Oficial de seguridad privada" required /></label>
    <div className="ats-form-pair"><label>Departamento<input name="department" placeholder="Ej. Operaciones" /></label><label>Ubicación<input name="location" placeholder="Ej. Zapote" /></label></div>
    <div className="ats-form-pair"><label>Jornada<select name="employment_type" defaultValue="full_time"><option value="full_time">Tiempo completo</option><option value="part_time">Medio tiempo</option><option value="temporary">Temporal</option><option value="contract">Contrato</option><option value="internship">Pasantía</option></select></label><label>Cantidad de plazas<input name="openings_count" type="number" min="1" max="999" defaultValue="1" required /></label></div>
    <label>Fecha límite de postulación<input name="closes_on" type="date" min={today} /></label>
    <label>Descripción del puesto<textarea name="description" rows={4} placeholder="Responsabilidades, horario, lugar de trabajo y condiciones relevantes." /></label>
    <label>Requisitos del candidato<textarea name="requirements" rows={5} placeholder={"Ej. Carnet de portación al día\nCartas de servicio en seguridad privada\nDisponibilidad para el horario indicado"} /></label>
    <button className="save-button" disabled={pending}>Publicar vacante</button><ActionMessage state={state} />
  </form>;
}
function CandidateForm({ action, pending, state, jobs }: { action: (payload: FormData) => void; pending: boolean; state: RecruitmentActionState; jobs: RecruitmentJob[] }) {
  return <form action={action} className="ats-main-form"><label>Vacante<select name="job_id" required defaultValue=""><option value="" disabled>Seleccionar vacante</option>{jobs.map((job) => <option value={job.id} key={job.id}>{job.title}</option>)}</select></label><div className="ats-form-pair"><label>Nombre<input name="first_name" required /></label><label>Apellidos<input name="last_name" /></label></div><div className="ats-form-pair"><label>Teléfono<input name="phone" /></label><label>Identificación<input name="identification" /></label></div><label>Correo<input type="email" name="email" /></label><div className="ats-form-pair"><label>Provincia<input name="province" /></label><label>Disponibilidad<input name="availability" /></label></div><label>Experiencia<textarea name="experience_summary" rows={4} /></label><label>Origen<select name="source" defaultValue="manual"><option value="manual">Registro manual</option><option value="whatsapp">WhatsApp</option><option value="form">Formulario</option><option value="referral">Referido</option><option value="import">Importación</option></select></label><button className="save-button" disabled={pending || !jobs.length}>Crear postulación</button><ActionMessage state={state} /></form>;
}
function ActionMessage({ state }: { state: RecruitmentActionState }) {
  return state.error ? <p className="form-message error">{state.error}</p> : state.success ? <p className="form-message success">{state.success}</p> : null;
}
function fullName(candidate?: RecruitmentCandidate) { return candidate ? `${candidate.first_name} ${candidate.last_name ?? ""}`.trim() : "Talento"; }
function sourceLabel(source?: string) { return source === "whatsapp" ? "WhatsApp" : source === "referral" ? "Referido" : source === "form" ? "Formulario" : "Manual"; }
function formatDate(value: string) { return new Intl.DateTimeFormat("es-CR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
function formatDateOnly(value: string) { return new Intl.DateTimeFormat("es-CR", { dateStyle: "medium" }).format(new Date(value)); }
function employmentTypeLabel(value: string) { return ({ full_time: "Tiempo completo", part_time: "Medio tiempo", temporary: "Temporal", contract: "Contrato", internship: "Pasantía" } as Record<string, string>)[value] ?? value; }
