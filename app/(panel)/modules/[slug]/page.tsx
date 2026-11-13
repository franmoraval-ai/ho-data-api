import { AlertTriangle, CheckCheck, ClipboardList, Eye, FileCheck2, MessageCircleMore, MessagesSquare, Send, Trophy, UserRoundSearch, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";

import { ModuleIcon } from "@/components/module-icon";
import { StatCard } from "@/components/stat-card";
import { getCurrentMembership } from "@/lib/auth";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";
import { getConfiguredWidgetKeys } from "@/lib/module-analytics";
import { canManageBookings, canManageCases, canManageHr, canManageRecruitment, canManageServiceCatalog, canSubmitSafetyInspections } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CaseWorkspace, type CaseFile } from "./case-workspace";
import { BookingWorkspace, type Appointment, type AvailabilityRule, type BookingLocation, type BookingResource, type BookingService } from "./booking-workspace";
import { HrWorkspace, type HrEvaluation, type HrPerson, type HrRequest } from "./hr-workspace";
import {
  RecruitmentWorkspace,
  type RecruitmentApplication,
  type RecruitmentCandidate,
  type RecruitmentDocumentRequirement,
  type RecruitmentFollowup,
  type RecruitmentInterview,
  type RecruitmentJob,
  type RecruitmentStage,
  type RecruitmentStageHistory,
  type RecruitmentAssignee,
} from "./recruitment-workspace";
import { ServiceCatalogWorkspace, type CatalogCategory, type CatalogLocation, type CatalogService } from "./service-catalog-workspace";
import { BikeWorkspace } from "./bike-workspace";
import {
  SafetyChecklistWorkspace,
  SafetyPointsWorkspace,
  type SafetyChecklistRecord,
  type SafetyExpirationItemRecord,
  type SafetyPointRecord,
} from "./safety-workspace";
import {
  SafetyInspectionsWorkspace,
  type SafetyInspectionPoint,
  type SafetyInspectionRecord,
} from "./safety-inspections-workspace";
import {
  SafetyTrainingsWorkspace,
  type SafetyAttendanceRecord,
  type SafetyEmployeeRecord,
  type SafetyTrainingRecord,
} from "./safety-trainings-workspace";

export default async function ConfiguredModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (membership.isInternal) redirect("/dashboard");

  const { slug } = await params;
  const route = `/modules/${slug}`;
  const modules = await getCompanyDashboardModules(membership.companyId);
  const dashboardModule = modules.find((item) => item.route === route);

  if (!dashboardModule) redirect("/dashboard");

  if (dashboardModule.slug === "rrhh") {
    return <HrModule canManage={canManageHr(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "analitica") {
    return <AnalyticsModule companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "entregas-whatsapp") {
    return <WhatsAppDeliveriesModule companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "expedientes") {
    return <CaseModule canManage={canManageCases(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "reclutamiento") {
    return <RecruitmentModule canManage={canManageRecruitment(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "servicios") {
    return <ServiceCatalogModule canManage={canManageServiceCatalog(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "bike") {
    return <BikeModule companyId={membership.companyId} canManage={["owner","admin","manager"].includes(membership.role)} canConfigure={["owner","admin"].includes(membership.role)} />;
  }

  if (dashboardModule.slug === "reservaciones") {
    return <BookingModule canManage={canManageBookings(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "listas-control") {
    return <SafetyChecklistsModule canManage={canManageHr(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "puntos-nfc") {
    return <SafetyPointsModule canManage={canManageHr(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "inspecciones") {
    return <SafetyInspectionsModule canManage={canSubmitSafetyInspections(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  if (dashboardModule.slug === "capacitaciones") {
    return <SafetyTrainingsModule canManage={canManageHr(membership.role)} companyId={membership.companyId} dashboardModule={dashboardModule} />;
  }

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div>
          <p className="eyebrow">Módulo activo</p>
          <h1>{dashboardModule.name}</h1>
          <p>{dashboardModule.description}</p>
        </div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="content-panel module-workspace">
        <div className="empty-state">
          <ModuleIcon name={dashboardModule.icon} size={30} />
          <h2>{dashboardModule.name}</h2>
          <p>La operación de este módulo está lista para recibir sus widgets y métricas.</p>
        </div>
      </section>
    </div>
  );
}

async function BookingModule({ canManage, companyId, dashboardModule }: { canManage: boolean; companyId: string; dashboardModule: { name: string; description: string | null; icon: string } }) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [resources, services, locations, availability, appointments] = await Promise.all([
    supabase.from("booking_resources").select("id, name, resource_type, business_locations(name)").eq("company_id", companyId).eq("active", true).order("name"),
    supabase.from("business_services").select("id, name, duration_minutes, price").eq("company_id", companyId).eq("active", true).eq("booking_enabled", true).not("duration_minutes", "is", null).order("name"),
    supabase.from("business_locations").select("id, name").eq("company_id", companyId).eq("active", true).order("name"),
    supabase.from("booking_availability_rules").select("id, resource_id, weekday, starts_at, ends_at").eq("company_id", companyId).eq("active", true).order("weekday").order("starts_at"),
    supabase.from("appointments").select("id, customer_name, customer_phone, starts_at, ends_at, status, business_services(name), booking_resources(name)").eq("company_id", companyId).gte("starts_at", now).neq("status", "cancelled").order("starts_at").limit(100),
  ]);
  return <div className="page-stack"><header className="page-header module-page-header"><div><p className="eyebrow">Agenda operativa</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div><span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span></header><BookingWorkspace canManage={canManage} resources={(resources.data ?? []) as BookingResource[]} services={(services.data ?? []) as BookingService[]} locations={(locations.data ?? []) as BookingLocation[]} availability={(availability.data ?? []) as AvailabilityRule[]} appointments={(appointments.data ?? []) as Appointment[]} /></div>;
}

async function ServiceCatalogModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const [categories, locations, services] = await Promise.all([
    supabase.from("service_categories").select("id, name").eq("company_id", companyId).eq("active", true).order("position").order("name"),
    supabase.from("business_locations").select("id, name, address, opening_hours").eq("company_id", companyId).eq("active", true).order("name"),
    supabase.from("business_services").select("id, name, description, price, currency, duration_minutes, booking_enabled, active, service_categories(name)").eq("company_id", companyId).order("position").order("name"),
  ]);
  return <div className="page-stack">
    <header className="page-header module-page-header"><div><p className="eyebrow">Oferta comercial</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div><span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span></header>
    <ServiceCatalogWorkspace canManage={canManage} categories={(categories.data ?? []) as CatalogCategory[]} locations={(locations.data ?? []) as CatalogLocation[]} services={(services.data ?? []) as CatalogService[]} />
  </div>;
}

function pickRelationTitle(value: unknown): string | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const first = value[0] as { title?: string } | undefined;
    return first?.title ?? null;
  }
  if (typeof value === "object" && value !== null && "title" in value) {
    const relation = value as { title?: string };
    return relation.title ?? null;
  }
  return null;
}

async function SafetyChecklistsModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const [checklistsRows, itemsRows, remindersRows] = await Promise.all([
    supabase.from("safety_checklists").select("id, title, description, active").eq("company_id", companyId).order("title"),
    supabase.from("safety_checklist_items").select("id, checklist_id, prompt, position").eq("company_id", companyId).order("position"),
    supabase
      .from("safety_expiration_items")
      .select("id, item_name, item_type, serial_number, expires_on, remind_before_days, notes, active, checklist_id, created_at, updated_at, safety_checklists(title)")
      .eq("company_id", companyId)
      .order("expires_on", { ascending: true }),
  ]);

  const queryError = [checklistsRows, itemsRows, remindersRows].find((result) => result.error)?.error;
  if (queryError) {
    console.error("Safety checklist module lookup failed", { code: queryError.code, message: queryError.message });
  }

  const questionsByChecklist = new Map<string, string[]>();
  for (const item of itemsRows.data ?? []) {
    const list = questionsByChecklist.get(item.checklist_id) ?? [];
    list.push(item.prompt);
    questionsByChecklist.set(item.checklist_id, list);
  }

  const checklists: SafetyChecklistRecord[] = (checklistsRows.data ?? []).map((checklist) => ({
    id: checklist.id,
    title: checklist.title,
    description: checklist.description,
    active: checklist.active,
    questions: questionsByChecklist.get(checklist.id) ?? [],
  }));

  const reminders: SafetyExpirationItemRecord[] = (remindersRows.data ?? []).map((reminder) => ({
    id: reminder.id,
    item_name: reminder.item_name,
    item_type: reminder.item_type,
    serial_number: reminder.serial_number,
    expires_on: reminder.expires_on,
    remind_before_days: reminder.remind_before_days,
    notes: reminder.notes,
    active: reminder.active,
    checklist_id: reminder.checklist_id,
    checklist_title: pickRelationTitle(reminder.safety_checklists),
    created_at: reminder.created_at,
    updated_at: reminder.updated_at,
  }));

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Seguridad ocupacional</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <SafetyChecklistWorkspace canManage={canManage} checklists={checklists} reminders={reminders} />
    </div>
  );
}

async function SafetyPointsModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const [pointsRows, checklistsRows] = await Promise.all([
    supabase
      .from("safety_points")
      .select("id, name, code, location, active, checklist_id, safety_checklists(title)")
      .eq("company_id", companyId)
      .order("name"),
    supabase.from("safety_checklists").select("id, title, active").eq("company_id", companyId).order("title"),
  ]);

  const queryError = [pointsRows, checklistsRows].find((result) => result.error)?.error;
  if (queryError) {
    console.error("Safety points module lookup failed", { code: queryError.code, message: queryError.message });
  }

  const points: SafetyPointRecord[] = (pointsRows.data ?? []).map((point) => ({
    id: point.id,
    name: point.name,
    code: point.code,
    location: point.location,
    active: point.active,
    checklist_id: point.checklist_id,
    checklist_title: pickRelationTitle(point.safety_checklists),
  }));

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Seguridad ocupacional</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <SafetyPointsWorkspace
        canManage={canManage}
        checklists={(checklistsRows.data ?? []).map((checklist) => ({
          id: checklist.id,
          title: checklist.title,
          active: checklist.active,
        }))}
        points={points}
      />
    </div>
  );
}

async function SafetyInspectionsModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const pointsRows = await supabase
    .from("safety_points")
    .select("id, name, code, location, checklist_id, active, safety_checklists(title)")
    .eq("company_id", companyId)
    .eq("active", true)
    .order("name");

  const checklistIds = [...new Set((pointsRows.data ?? []).flatMap((point) => (point.checklist_id ? [point.checklist_id] : [])))];
  const [itemsRows, inspectionsRows] = await Promise.all([
    checklistIds.length
      ? supabase.from("safety_checklist_items").select("id, checklist_id, prompt, position").eq("company_id", companyId).in("checklist_id", checklistIds).order("position")
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("safety_inspections")
      .select("id, point_id, result, notes, inspected_at")
      .eq("company_id", companyId)
      .order("inspected_at", { ascending: false })
      .limit(150),
  ]);

  const inspectionIds = (inspectionsRows.data ?? []).map((inspection) => inspection.id);
  const answersRows = inspectionIds.length
    ? await supabase
      .from("safety_inspection_answers")
      .select("inspection_id, response")
      .eq("company_id", companyId)
      .in("inspection_id", inspectionIds)
    : { data: [], error: null };

  const queryError = [pointsRows, itemsRows, inspectionsRows, answersRows].find((result) => result.error)?.error;
  if (queryError) {
    console.error("Safety inspections module lookup failed", { code: queryError.code, message: queryError.message });
  }

  const questionsByChecklist = new Map<string, Array<{ id: string; prompt: string; position: number }>>();
  for (const item of itemsRows.data ?? []) {
    const list = questionsByChecklist.get(item.checklist_id) ?? [];
    list.push({ id: item.id, prompt: item.prompt, position: item.position });
    questionsByChecklist.set(item.checklist_id, list);
  }

  const points: SafetyInspectionPoint[] = (pointsRows.data ?? []).map((point) => ({
    id: point.id,
    name: point.name,
    code: point.code,
    location: point.location,
    checklist_title: pickRelationTitle(point.safety_checklists),
    questions: point.checklist_id ? questionsByChecklist.get(point.checklist_id) ?? [] : [],
  }));

  const pointById = new Map(points.map((point) => [point.id, point]));
  const answersSummary = new Map<string, { total: number; fail: number }>();
  for (const answer of answersRows.data ?? []) {
    const summary = answersSummary.get(answer.inspection_id) ?? { total: 0, fail: 0 };
    summary.total += 1;
    if (answer.response === "fail") summary.fail += 1;
    answersSummary.set(answer.inspection_id, summary);
  }

  const inspections: SafetyInspectionRecord[] = (inspectionsRows.data ?? []).flatMap((inspection) => {
    const point = pointById.get(inspection.point_id);
    if (!point) return [];
    const summary = answersSummary.get(inspection.id) ?? { total: 0, fail: 0 };
    return [{
      id: inspection.id,
      point_name: point.name,
      point_code: point.code,
      result: inspection.result,
      notes: inspection.notes,
      inspected_at: inspection.inspected_at,
      answers_count: summary.total,
      fail_count: summary.fail,
    }];
  });

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Seguridad ocupacional</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <SafetyInspectionsWorkspace canSubmit={canManage} inspections={inspections} points={points} />
    </div>
  );
}

async function SafetyTrainingsModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const [employeesRows, trainingsRows, attendanceRows] = await Promise.all([
    supabase
      .from("safety_employees")
      .select("id, full_name, position, email, status")
      .eq("company_id", companyId)
      .order("full_name"),
    supabase
      .from("safety_trainings")
      .select("id, title, session_date, instructor, notes, status")
      .eq("company_id", companyId)
      .order("session_date", { ascending: false })
      .limit(200),
    supabase
      .from("safety_training_attendance")
      .select("id, training_id, employee_id, status, recorded_at")
      .eq("company_id", companyId)
      .order("recorded_at", { ascending: false })
      .limit(400),
  ]);

  const queryError = [employeesRows, trainingsRows, attendanceRows].find((result) => result.error)?.error;
  if (queryError) {
    console.error("Safety trainings module lookup failed", { code: queryError.code, message: queryError.message });
  }

  const employeeNames = new Map((employeesRows.data ?? []).map((item) => [item.id, item.full_name]));
  const trainingTitles = new Map((trainingsRows.data ?? []).map((item) => [item.id, item.title]));

  const employeeAttendanceCounts = new Map<string, number>();
  const trainingAttendanceCounts = new Map<string, { present: number; absent: number; justified: number }>();
  for (const row of attendanceRows.data ?? []) {
    employeeAttendanceCounts.set(row.employee_id, (employeeAttendanceCounts.get(row.employee_id) ?? 0) + 1);
    const summary = trainingAttendanceCounts.get(row.training_id) ?? { present: 0, absent: 0, justified: 0 };
    if (row.status === "present") summary.present += 1;
    if (row.status === "absent") summary.absent += 1;
    if (row.status === "justified") summary.justified += 1;
    trainingAttendanceCounts.set(row.training_id, summary);
  }

  const employees: SafetyEmployeeRecord[] = (employeesRows.data ?? []).map((employee) => ({
    id: employee.id,
    full_name: employee.full_name,
    position: employee.position,
    email: employee.email,
    status: employee.status,
    attendance_count: employeeAttendanceCounts.get(employee.id) ?? 0,
  }));

  const trainings: SafetyTrainingRecord[] = (trainingsRows.data ?? []).map((training) => {
    const summary = trainingAttendanceCounts.get(training.id) ?? { present: 0, absent: 0, justified: 0 };
    return {
      id: training.id,
      title: training.title,
      session_date: training.session_date,
      instructor: training.instructor,
      notes: training.notes,
      status: training.status,
      present_count: summary.present,
      absent_count: summary.absent,
      justified_count: summary.justified,
    };
  });

  const attendance: SafetyAttendanceRecord[] = (attendanceRows.data ?? []).flatMap((row) => {
    const employeeName = employeeNames.get(row.employee_id);
    const trainingTitle = trainingTitles.get(row.training_id);
    if (!employeeName || !trainingTitle) return [];
    return [{
      id: row.id,
      employee_name: employeeName,
      training_title: trainingTitle,
      status: row.status,
      recorded_at: row.recorded_at,
    }];
  });

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Seguridad ocupacional</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <SafetyTrainingsWorkspace attendance={attendance} canManage={canManage} employees={employees} trainings={trainings} />
    </div>
  );
}

async function RecruitmentModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const admin = createAdminClient();
  const [stageRows, jobRows, candidateRows, applicationRows, interviewRows, followupRows, requirementRows, documentRows, historyRows, memberRows] = await Promise.all([
    supabase.from("recruitment_stage_definitions")
      .select("id, name, category, color, position")
      .eq("company_id", companyId).eq("active", true).order("position"),
    supabase.from("recruitment_job_openings")
      .select("id, title, department, location, employment_type, description, requirements, status, openings_count, closes_at, created_at")
      .eq("company_id", companyId).order("created_at", { ascending: false }),
    supabase.from("recruitment_candidate_profiles")
      .select("id, first_name, last_name, phone, email, province, canton, district, preferred_schedule, transportation, driver_license, weekend_availability, experience_summary, availability, source, status, profile_completion_percentage, contact_id, whatsapp_conversation_id")
      .eq("company_id", companyId).neq("status", "archived").order("created_at", { ascending: false }).limit(500),
    supabase.from("recruitment_job_applications")
      .select("id, candidate_id, job_id, stage_id, assigned_to, applied_at, updated_at, priority, next_followup_at, interview_at, score, notes")
      .eq("company_id", companyId).order("updated_at", { ascending: false }).limit(500),
    supabase.from("recruitment_interviews")
      .select("id, application_id, scheduled_at, status, location, duration_minutes")
      .eq("company_id", companyId).gte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(100),
    supabase.from("recruitment_followups")
      .select("id, application_id, due_at, status, note")
      .eq("company_id", companyId).eq("status", "pending").order("due_at").limit(100),
    supabase.from("recruitment_document_requirements")
      .select("id, application_id, document_kind, label, position, required, status, received_at")
      .eq("company_id", companyId).order("position"),
    supabase.from("recruitment_candidate_documents")
      .select("id, application_id, requirement_id, document_kind, classification_status, file_name, storage_path, mime_type, size_bytes, source, whatsapp_message_id, created_at")
      .eq("company_id", companyId).order("created_at", { ascending: false }),
    supabase.from("recruitment_application_stage_history")
      .select("id, application_id, from_stage_id, to_stage_id, note, created_at")
      .eq("company_id", companyId).order("created_at", { ascending: false }).limit(2000),
    supabase.rpc("get_company_member_directory", { target_company_id: companyId }),
  ]);

  const directConversationIds = [...new Set((candidateRows.data ?? []).flatMap((candidate) =>
    candidate.whatsapp_conversation_id ? [candidate.whatsapp_conversation_id] : []
  ))];
  const contactIds = [...new Set((candidateRows.data ?? []).flatMap((candidate) =>
    candidate.contact_id ? [candidate.contact_id] : []
  ))];
  const [conversationRows, sessionRows] = contactIds.length ? await Promise.all([
    supabase.from("conversations")
      .select("id, contact_id")
      .eq("company_id", companyId)
      .in("contact_id", contactIds)
      .order("last_message_at", { ascending: false }),
    admin.from("recruitment_whatsapp_sessions")
      .select("conversation_id, application_id, updated_at")
      .eq("company_id", companyId)
      .in("contact_id", contactIds)
      .not("application_id", "is", null)
      .order("updated_at", { ascending: false }),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const conversationIds = [...new Set([
    ...directConversationIds,
    ...(conversationRows.data ?? []).map((conversation) => conversation.id),
    ...(sessionRows.data ?? []).map((session) => session.conversation_id),
  ])];
  const mediaRows = conversationIds.length ? await supabase.from("messages")
    .select("id, conversation_id, whatsapp_message_id, message_type, media_filename, media_mime_type, created_at")
    .eq("company_id", companyId)
    .eq("direction", "inbound")
    .in("conversation_id", conversationIds)
    .in("message_type", ["image", "document"])
    .order("created_at", { ascending: false }) : { data: [], error: null };

  const queryError = [stageRows, jobRows, candidateRows, applicationRows, interviewRows, followupRows, requirementRows, documentRows, historyRows, memberRows, conversationRows, sessionRows, mediaRows]
    .find((result) => result.error)?.error;
  if (queryError) {
    console.error("Recruitment workspace lookup failed", { code: queryError.code, message: queryError.message });
  }
  const documents = await Promise.all((documentRows.data ?? []).map(async (document) => {
    const { data } = await supabase.storage.from("recruitment-documents")
      .createSignedUrl(document.storage_path, 600);
    return { ...document, download_url: data?.signedUrl ?? null, persisted: true };
  }));
  const importedMessageIds = new Set((documentRows.data ?? []).flatMap((document) =>
    document.whatsapp_message_id ? [document.whatsapp_message_id] : []
  ));
  const importedFileNames = new Map<string, Set<string>>();
  for (const document of documentRows.data ?? []) {
    const applicationFiles = importedFileNames.get(document.application_id) ?? new Set<string>();
    applicationFiles.add(document.file_name.trim().toLocaleLowerCase("es"));
    importedFileNames.set(document.application_id, applicationFiles);
  }
  const applicationByCandidate = new Map<string, string>();
  for (const application of applicationRows.data ?? []) {
    if (!applicationByCandidate.has(application.candidate_id)) applicationByCandidate.set(application.candidate_id, application.id);
  }
  const candidateByContact = new Map<string, NonNullable<typeof candidateRows.data>[number]>();
  const candidateByConversation = new Map<string, NonNullable<typeof candidateRows.data>[number]>();
  for (const candidate of candidateRows.data ?? []) {
    if (!applicationByCandidate.has(candidate.id)) continue;
    if (candidate.contact_id && !candidateByContact.has(candidate.contact_id)) candidateByContact.set(candidate.contact_id, candidate);
    if (candidate.whatsapp_conversation_id && !candidateByConversation.has(candidate.whatsapp_conversation_id)) {
      candidateByConversation.set(candidate.whatsapp_conversation_id, candidate);
    }
  }
  for (const conversation of conversationRows.data ?? []) {
    const candidate = candidateByContact.get(conversation.contact_id);
    if (candidate && !candidateByConversation.has(conversation.id)) candidateByConversation.set(conversation.id, candidate);
  }
  const applicationByConversation = new Map<string, string>();
  for (const session of sessionRows.data ?? []) {
    if (session.application_id && !applicationByConversation.has(session.conversation_id)) {
      applicationByConversation.set(session.conversation_id, session.application_id);
    }
  }
  const seenConversationDocuments = new Set<string>();
  const conversationDocuments = (mediaRows.data ?? []).flatMap((message) => {
    if (message.whatsapp_message_id && importedMessageIds.has(message.whatsapp_message_id)) return [];
    const candidate = candidateByConversation.get(message.conversation_id);
    const applicationId = applicationByConversation.get(message.conversation_id) ??
      (candidate ? applicationByCandidate.get(candidate.id) : null);
    if (!applicationId) return [];
    if (message.message_type === "document" && message.media_filename) {
      const normalizedFileName = message.media_filename.trim().toLocaleLowerCase("es");
      if (importedFileNames.get(applicationId)?.has(normalizedFileName)) return [];
      const documentKey = `${applicationId}:${normalizedFileName}`;
      if (seenConversationDocuments.has(documentKey)) return [];
      seenConversationDocuments.add(documentKey);
    }
    const isImage = message.message_type === "image";
    return [{
      id: `conversation-${message.id}`,
      application_id: applicationId,
      requirement_id: null,
      document_kind: null,
      classification_status: "unclassified",
      file_name: message.media_filename || (isImage ? "Imagen recibida por WhatsApp" : "Documento recibido por WhatsApp"),
      mime_type: message.media_mime_type || (isImage ? "image/jpeg" : "application/pdf"),
      size_bytes: 0,
      source: "whatsapp",
      created_at: message.created_at,
      download_url: `/api/messages/${message.id}/media`,
      persisted: false,
      source_message_id: message.id,
    }];
  });

  return (
    <div className="page-stack ats-page">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Talento y selección</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <RecruitmentWorkspace
        canManage={canManage}
        stages={(stageRows.data ?? []) as RecruitmentStage[]}
        jobs={(jobRows.data ?? []) as RecruitmentJob[]}
        candidates={(candidateRows.data ?? []) as RecruitmentCandidate[]}
        applications={(applicationRows.data ?? []) as RecruitmentApplication[]}
        interviews={(interviewRows.data ?? []) as RecruitmentInterview[]}
        followups={(followupRows.data ?? []) as RecruitmentFollowup[]}
        requirements={(requirementRows.data ?? []) as RecruitmentDocumentRequirement[]}
        documents={[...documents, ...conversationDocuments]}
        stageHistory={(historyRows.data ?? []) as RecruitmentStageHistory[]}
        assignees={((memberRows.data ?? []) as RecruitmentAssignee[]).filter((member: RecruitmentAssignee) => member.active)}
      />
    </div>
  );
}

async function CaseModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_files")
    .select("id, applicant_name, applicant_phone, process_type, status, priority, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    console.error("Case file lookup failed", { code: error.code, message: error.message });
  }

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Operación documental</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <CaseWorkspace canManage={canManage} records={(data ?? []) as CaseFile[]} />
    </div>
  );
}

async function HrModule({
  canManage,
  companyId,
  dashboardModule,
}: {
  canManage: boolean;
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string; config: Record<string, unknown> };
}) {
  const supabase = await createClient();
  const [employees, candidates, openRequests, activeEvaluations, peopleRows, requestRows, evaluationRows] = await Promise.all([
    supabase.from("hr_people").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("person_type", "employee").eq("status", "active"),
    supabase.from("hr_people").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("person_type", "candidate").not("status", "in", "(rejected,archived)"),
    supabase.from("hr_requests").select("id", { count: "exact", head: true }).eq("company_id", companyId).in("status", ["pending", "in_review"]),
    supabase.from("hr_evaluations").select("id", { count: "exact", head: true }).eq("company_id", companyId).in("status", ["in_progress", "completed"]),
    supabase.from("hr_people").select("id, full_name, person_type, position, department, status").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
    supabase.from("hr_requests").select("id, title, request_type, status, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
    supabase.from("hr_evaluations").select("id, name, status, human_review_status, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(30),
  ]);
  const availableMetrics = {
    active_employees: { icon: UsersRound, label: "Colaboradores activos", value: employees.count ?? 0 },
    open_candidates: { icon: UserRoundSearch, label: "Candidatos abiertos", value: candidates.count ?? 0 },
    pending_requests: { icon: ClipboardList, label: "Solicitudes pendientes", value: openRequests.count ?? 0 },
    active_evaluations: { icon: FileCheck2, label: "Evaluaciones activas", value: activeEvaluations.count ?? 0, detail: "Requieren revisión humana" },
  };
  const metricKeys = getConfiguredWidgetKeys("rrhh", dashboardModule.config);

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Módulo activo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="metric-grid client-metrics" aria-label="Métricas RRHH">
        {metricKeys.map((key) => {
          const metric = availableMetrics[key as keyof typeof availableMetrics];
          return metric ? <StatCard key={key} {...metric} /> : null;
        })}
      </section>
      {canManage ? (
        <HrWorkspace
          evaluations={(evaluationRows.data ?? []) as HrEvaluation[]}
          people={(peopleRows.data ?? []) as HrPerson[]}
          requests={(requestRows.data ?? []) as HrRequest[]}
        />
      ) : (
        <section className="content-panel module-workspace"><div className="empty-state"><ModuleIcon name={dashboardModule.icon} size={30} /><h2>Acceso de consulta</h2><p>Las métricas están disponibles; un gestor de RRHH administra los registros operativos.</p></div></section>
      )}
    </div>
  );
}

async function AnalyticsModule({
  companyId,
  dashboardModule,
}: {
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string; config: Record<string, unknown> };
}) {
  const supabase = await createClient();
  const [conversations, messages, openLeads, wonLeads] = await Promise.all([
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("company_id", companyId).not("stage", "in", "(won,lost)"),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("stage", "won"),
  ]);
  const availableMetrics = {
    total_conversations: { icon: MessagesSquare, label: "Conversaciones", value: conversations.count ?? 0 },
    total_messages: { icon: MessageCircleMore, label: "Mensajes", value: messages.count ?? 0 },
    open_leads: { icon: UserRoundSearch, label: "Oportunidades abiertas", value: openLeads.count ?? 0 },
    won_leads: { icon: Trophy, label: "Oportunidades ganadas", value: wonLeads.count ?? 0 },
  };
  const metricKeys = getConfiguredWidgetKeys("analitica", dashboardModule.config);

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Módulo activo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      {metricKeys.length ? (
        <section className="metric-grid client-metrics" aria-label="Métricas configuradas">
          {metricKeys.map((key) => {
            const metric = availableMetrics[key as keyof typeof availableMetrics];
            return metric ? <StatCard key={key} {...metric} /> : null;
          })}
        </section>
      ) : (
        <section className="content-panel module-workspace"><div className="empty-state"><ModuleIcon name={dashboardModule.icon} size={30} /><h2>Sin widgets configurados</h2><p>El equipo HO Data puede habilitar métricas desde la ficha 360 del cliente.</p></div></section>
      )}
    </div>
  );
}

function formatDeliveryDate(value: string) {
  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

async function WhatsAppDeliveriesModule({
  companyId,
  dashboardModule,
}: {
  companyId: string;
  dashboardModule: { name: string; description: string | null; icon: string };
}) {
  const supabase = await createClient();
  const dashboardResult = await supabase.rpc("get_whatsapp_delivery_dashboard", {
    target_company_id: companyId,
    target_limit: 100,
  });
  const dashboard = (dashboardResult.data ?? { counts: {}, records: [] }) as {
    counts: Record<string, number>;
    records: Array<{
      id: string;
      whatsapp_message_id: string;
      message_text: string | null;
      supervisor_name: string | null;
      recipient_name: string | null;
      recipient_phone_masked: string | null;
      site: string | null;
      category: string | null;
      priority: string | null;
      sent_at: string | null;
      status: string | null;
      status_at: string | null;
      error_code: number | null;
      error_message: string | null;
      number_label: string | null;
    }>;
  };
  const records = dashboard.records;
  const counts = dashboard.counts;
  const labels: Record<string, string> = {
    pending: "Pendiente",
    sent: "Enviado",
    delivered: "Entregado",
    read: "Leído",
    failed: "Fallido",
  };

  return (
    <div className="page-stack">
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Canal operativo</p><h1>{dashboardModule.name}</h1><p>{dashboardModule.description}</p></div>
        <span className="module-page-icon"><ModuleIcon name={dashboardModule.icon} size={24} /></span>
      </header>
      <section className="webhook-summary delivery-summary" aria-label="Resumen de entregas">
        <article><Send aria-hidden="true" /><span>Enviados</span><strong>{counts.sent}</strong></article>
        <article><CheckCheck aria-hidden="true" /><span>Entregados</span><strong>{counts.delivered}</strong></article>
        <article><Eye aria-hidden="true" /><span>Leídos</span><strong>{counts.read}</strong></article>
        <article><AlertTriangle aria-hidden="true" /><span>Fallidos</span><strong>{counts.failed}</strong></article>
      </section>
      <section className="data-panel">
        {records.length ? (
          <div className="table-scroll">
            <table className="data-table webhook-table notification-table">
              <thead><tr><th>Aviso</th><th>Supervisor</th><th>Destino</th><th>Sitio</th><th>Entrega</th><th>Enviado</th><th>Error</th></tr></thead>
              <tbody>
                {records.map((record) => {
                  const status = record.status ?? "pending";

                  return (
                    <tr key={record.id}>
                      <td className="notification-message-cell">
                        <div className="notification-meta">
                          {record.category ? <span>{record.category}</span> : null}
                          {record.priority ? <span className={`priority-badge priority-${record.priority}`}>{record.priority}</span> : null}
                        </div>
                        <p className="notification-message">{record.message_text ?? "Detalle no registrado"}</p>
                        <code title={record.whatsapp_message_id}>{record.whatsapp_message_id.slice(-16)}</code>
                      </td>
                      <td>{record.supervisor_name ?? "-"}</td>
                      <td>
                        <strong className="notification-secondary">{record.recipient_name ?? "-"}</strong>
                        {record.recipient_phone_masked ? <span className="notification-secondary">{record.recipient_phone_masked}</span> : null}
                      </td>
                      <td>
                        <strong className="notification-secondary">{record.site ?? "-"}</strong>
                        <span className="notification-secondary">{record.number_label ?? "Sin etiqueta"}</span>
                      </td>
                      <td><span className={`status-dot delivery-${status}`}>{labels[status] ?? status}</span></td>
                      <td>{record.sent_at ? <time dateTime={record.sent_at}>{formatDeliveryDate(record.sent_at)}</time> : record.status_at ? <time dateTime={record.status_at}>{formatDeliveryDate(record.status_at)}</time> : "-"}</td>
                      <td className="webhook-error">{record.error_code ? `${record.error_code}: ${record.error_message ?? "Error de Meta"}` : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><CheckCheck aria-hidden="true" size={28} /><h2>Sin entregas registradas</h2><p>Los próximos avisos aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}


async function BikeModule({companyId,canManage,canConfigure}:{companyId:string;canManage:boolean;canConfigure:boolean}) {
 const db=await createClient();
 const [customers,bicycles,orders,reminders,services,appointments,numbers,settings]=await Promise.all([
  db.from("bike_customers").select("id,full_name,phone,email,notes,reminders_opt_in").eq("company_id",companyId).order("full_name").limit(500),
  db.from("bike_bicycles").select("id,customer_id,brand,model,category,frame_serial").eq("company_id",companyId).order("created_at",{ascending:false}).limit(500),
  db.from("bike_work_orders").select("id,bicycle_id,status,description,mechanic_notes,price_crc,next_maintenance_on,received_at").eq("company_id",companyId).order("received_at",{ascending:false}).limit(300),
  db.from("bike_reminders").select("id,status,remind_on,bicycle_id").eq("company_id",companyId).in("status",["pending","processing","failed"]).order("remind_on").limit(100),
  db.from("business_services").select("id,name").eq("company_id",companyId).eq("active",true).order("name"),
  db.from("appointments").select("id,customer_name,starts_at").eq("company_id",companyId).order("starts_at",{ascending:false}).limit(100),
  db.from("whatsapp_numbers").select("id,label").eq("company_id",companyId).eq("active",true).eq("mode","commercial"),
  db.from("bike_reminder_settings").select("enabled,whatsapp_number_id,template_name,language_code").eq("company_id",companyId).maybeSingle(),
 ]);
 const failure=[customers,bicycles,orders,reminders,services,appointments,numbers,settings].find(result=>result.error)?.error;
 if(failure){console.error("Bike workspace loading failed",{code:failure.code});return <div className="content-panel"><h2>Taller de bicicletas</h2><p>No se pudieron consultar los datos. Verificá que las migraciones estén aplicadas y el módulo habilitado.</p></div>}
 return <div className="page-stack"><header className="page-header module-page-header"><div><p className="eyebrow">HO Data Bike</p><h1>Taller de bicicletas</h1><p>Clientes, bicicletas y mantenimiento desde un solo lugar.</p></div></header><BikeWorkspace customers={customers.data??[]} bicycles={bicycles.data??[]} orders={orders.data??[]} reminders={reminders.data??[]} services={services.data??[]} appointments={appointments.data??[]} numbers={numbers.data??[]} settings={settings.data} canManage={canManage} canConfigure={canConfigure}/></div>;
}
