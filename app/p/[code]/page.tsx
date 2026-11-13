import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembershipContext } from "@/lib/auth";
import { canManageCases } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  SafetyInspectionsWorkspace,
  type SafetyInspectionPoint,
  type SafetyInspectionRecord,
} from "@/app/(panel)/modules/[slug]/safety-inspections-workspace";

type SafetyPointCommentRecord = {
  id: string;
  reviewer_name: string;
  reviewer_contact: string | null;
  comment: string;
  created_at: string;
};

function getChecklistTitle(value: unknown) {
  const relation = Array.isArray(value) ? value[0] : value;
  if (relation && typeof relation === "object" && "title" in relation) {
    const typedRelation = relation as { title?: string };
    return typedRelation.title ?? null;
  }
  return null;
}

function getPublicCommentStatusMessage(status?: string) {
  if (!status) return null;
  if (status === "ok") return { text: "Comentario enviado correctamente.", error: false };
  if (status === "invalid-data") return { text: "Completa nombre y comentario para enviar la observación.", error: true };
  if (status === "not-found") return { text: "No se encontró un punto activo para este código.", error: true };
  if (status === "ambiguous") return { text: "Este código existe en varias empresas. Contacta al supervisor para usar un código único.", error: true };
  return { text: "No se pudo enviar el comentario. Intenta de nuevo.", error: true };
}

function getPdfReportHref(code: string, companyId?: string) {
  const base = `/api/public/safety-points/report/pdf?code=${encodeURIComponent(code)}`;
  return companyId ? `${base}&company_id=${encodeURIComponent(companyId)}` : base;
}

function getExcelReportHref(code: string, companyId?: string) {
  const base = `/api/public/safety-points/report/excel?code=${encodeURIComponent(code)}`;
  return companyId ? `${base}&company_id=${encodeURIComponent(companyId)}` : base;
}

export default async function SafetyPointPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ comment?: string }>;
}) {
  const { code } = await params;
  const query = await searchParams;
  const normalizedCode = String(code ?? "").trim().toLowerCase();

  const membershipContext = await getCurrentMembershipContext();
  if (!membershipContext) {
    return renderPublicSafetyPointPage(normalizedCode, query.comment);
  }

  const membership = membershipContext.current;
  if (membership.isInternal) redirect("/dashboard");

  const supabase = await createClient();
  const { data: point } = await supabase
    .from("safety_points")
    .select("id, name, code, location, checklist_id, active, safety_checklists(title)")
    .eq("company_id", membership.companyId)
    .eq("code", normalizedCode)
    .eq("active", true)
    .maybeSingle();

  if (!point) {
    const nonInternalMemberships = membershipContext.memberships
      .filter((item) => !item.isInternal);
    const companyById = new Map(
      nonInternalMemberships.map((item) => [item.companyId, item])
    );
    const candidateCompanyIds = nonInternalMemberships
      .filter((item) => item.companyId !== membership.companyId)
      .map((item) => item.companyId);

    if (candidateCompanyIds.length) {
      const { data: candidatePoints } = await supabase
        .from("safety_points")
        .select("company_id")
        .eq("code", normalizedCode)
        .eq("active", true)
        .in("company_id", candidateCompanyIds);

      const matchingCompanyIds = [...new Set((candidatePoints ?? []).map((item) => item.company_id))];

      if (matchingCompanyIds.length === 1) {
        const switchUrl = `/p/${encodeURIComponent(normalizedCode)}/switch?company_id=${encodeURIComponent(matchingCompanyIds[0])}`;
        redirect(switchUrl);
      }

      if (matchingCompanyIds.length > 1) {
        const candidates = matchingCompanyIds
          .map((companyId) => companyById.get(companyId))
          .filter((item): item is NonNullable<typeof item> => Boolean(item));

        return (
          <div className="page-stack compact-page-stack">
            <header className="page-header module-page-header">
              <div>
                <p className="eyebrow">Seguridad ocupacional</p>
                <h1>Selecciona empresa</h1>
                <p>El codigo {normalizedCode || "solicitado"} existe en varias empresas asociadas a tu usuario.</p>
              </div>
            </header>
            <section className="content-panel">
              <p className="form-message">Elige la empresa correcta para abrir la inspeccion de este punto NFC.</p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {candidates.map((candidate) => (
                  <Link
                    className="save-button"
                    href={`/p/${encodeURIComponent(normalizedCode)}/switch?company_id=${encodeURIComponent(candidate.companyId)}`}
                    key={candidate.companyId}
                  >
                    Abrir como {candidate.companyName}
                  </Link>
                ))}
              </div>
            </section>
          </div>
        );
      }
    }

    return (
      <div className="page-stack compact-page-stack">
        <header className="page-header module-page-header">
          <div>
            <p className="eyebrow">Seguridad ocupacional</p>
            <h1>Punto no disponible</h1>
            <p>No encontramos el codigo {normalizedCode || "solicitado"} para la empresa activa en este telefono.</p>
          </div>
        </header>
        <section className="content-panel">
          <p className="form-message error">
            Verifica que el usuario del telefono sea de la misma empresa donde se creo el punto, o cambia de empresa y vuelve a abrir la etiqueta NFC.
          </p>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Siguiente paso</p>
              <h2>Validar acceso y codigo</h2>
            </div>
          </div>
          <p>Si el punto existe y esta activo, el enlace abrira la inspeccion automaticamente.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="save-button" href="/dashboard">Ir al panel</Link>
            <Link className="secondary-button" href="/modules/puntos-nfc">Ver puntos NFC</Link>
          </div>
        </section>
      </div>
    );
  }

  const [itemsResult, inspectionsResult, commentsResult] = await Promise.all([
    point.checklist_id
      ? supabase
        .from("safety_checklist_items")
        .select("id, prompt, position")
        .eq("company_id", membership.companyId)
        .eq("checklist_id", point.checklist_id)
        .order("position", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      .from("safety_inspections")
      .select("id, point_id, result, notes, inspected_at")
      .eq("company_id", membership.companyId)
      .eq("point_id", point.id)
      .order("inspected_at", { ascending: false })
      .limit(25),
    supabase
      .from("safety_point_comments")
      .select("id, reviewer_name, reviewer_contact, comment, created_at")
      .eq("company_id", membership.companyId)
      .eq("point_id", point.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const inspectionIds = (inspectionsResult.data ?? []).map((item) => item.id);
  const answersResult = inspectionIds.length
    ? await supabase
      .from("safety_inspection_answers")
      .select("inspection_id, response")
      .eq("company_id", membership.companyId)
      .in("inspection_id", inspectionIds)
    : { data: [] };

  const answerSummary = new Map<string, { total: number; fail: number }>();
  for (const row of answersResult.data ?? []) {
    const summary = answerSummary.get(row.inspection_id) ?? { total: 0, fail: 0 };
    summary.total += 1;
    if (row.response === "fail") summary.fail += 1;
    answerSummary.set(row.inspection_id, summary);
  }

  const checklistTitle = getChecklistTitle(point.safety_checklists);
  const selectedPoint: SafetyInspectionPoint = {
    id: point.id,
    name: point.name,
    code: point.code,
    location: point.location,
    checklist_title: checklistTitle,
    questions: (itemsResult.data ?? []).map((item) => ({
      id: item.id,
      prompt: item.prompt,
      position: item.position,
    })),
  };

  const comments = (commentsResult.data ?? []) as SafetyPointCommentRecord[];
  const pdfHref = getPdfReportHref(point.code, membership.companyId);
  const excelHref = getExcelReportHref(point.code, membership.companyId);

  const inspections: SafetyInspectionRecord[] = (inspectionsResult.data ?? []).map((item) => {
    const summary = answerSummary.get(item.id) ?? { total: 0, fail: 0 };
    return {
      id: item.id,
      point_name: point.name,
      point_code: point.code,
      result: item.result,
      notes: item.notes,
      inspected_at: item.inspected_at,
      answers_count: summary.total,
      fail_count: summary.fail,
    };
  });

  return (
    <div className="page-stack compact-page-stack">
      <header className="page-header module-page-header">
        <div>
          <p className="eyebrow">Seguridad ocupacional</p>
          <h1>{point.name}</h1>
          <p>{point.location ?? "Punto de inspección"} · Código {point.code}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <Link className="secondary-button" href={pdfHref} target="_blank">Descargar PDF</Link>
            <Link className="secondary-button" href={excelHref} target="_blank">Descargar Excel</Link>
          </div>
        </div>
      </header>
      <SafetyInspectionsWorkspace
        canSubmit={canManageCases(membership.role)}
        initialPointId={point.id}
        inspections={inspections}
        lockedPoint
        points={[selectedPoint]}
      />
      <section className="content-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Bitácora</p><h2>Comentarios de visitantes</h2></div>
        </div>
        {comments.length ? (
          <div className="hr-record-list">
            {comments.map((comment) => (
              <article className="inspection-entry" key={comment.id}>
                <div>
                  <strong>{comment.reviewer_name}</strong>
                  <span>{new Date(comment.created_at).toLocaleString("es")}</span>
                </div>
                <small>{comment.reviewer_contact ?? "Sin contacto"}</small>
                <p>{comment.comment}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h2>Aún sin comentarios</h2>
            <p>Las observaciones de visitantes aparecerán aquí.</p>
          </div>
        )}
      </section>
    </div>
  );
}

async function renderPublicSafetyPointPage(normalizedCode: string, status?: string) {
  const admin = createAdminClient();
  const statusMessage = getPublicCommentStatusMessage(status);

  const { data: points, error: pointError } = await admin
    .from("safety_points")
    .select("id, company_id, name, code, location, checklist_id, safety_checklists(title)")
    .eq("code", normalizedCode)
    .eq("active", true)
    .limit(2);

  if (pointError || !points?.length) {
    return (
      <div className="page-stack compact-page-stack">
        <header className="page-header module-page-header">
          <div>
            <p className="eyebrow">Seguridad ocupacional</p>
            <h1>Punto no disponible</h1>
            <p>No encontramos el codigo {normalizedCode || "solicitado"}.</p>
          </div>
        </header>
        <section className="content-panel">
          <p className="form-message error">Verifica el enlace NFC o solicita apoyo al supervisor.</p>
          <Link className="save-button" href="/login">Iniciar sesión</Link>
        </section>
      </div>
    );
  }

  if (points.length > 1) {
    return (
      <div className="page-stack compact-page-stack">
        <header className="page-header module-page-header">
          <div>
            <p className="eyebrow">Seguridad ocupacional</p>
            <h1>Código no único</h1>
            <p>El codigo {normalizedCode} existe en varias empresas.</p>
          </div>
        </header>
        <section className="content-panel">
          <p className="form-message error">Contacta al supervisor para usar una etiqueta con código único.</p>
          <Link className="save-button" href="/login">Iniciar sesión</Link>
        </section>
      </div>
    );
  }

  const point = points[0];
  const pdfHref = getPdfReportHref(point.code, point.company_id);
  const excelHref = getExcelReportHref(point.code, point.company_id);
  const checklistTitle = getChecklistTitle(point.safety_checklists);
  const [itemsResult, commentsResult] = await Promise.all([
    point.checklist_id
      ? admin
        .from("safety_checklist_items")
        .select("id, prompt, position")
        .eq("checklist_id", point.checklist_id)
        .order("position", { ascending: true })
      : Promise.resolve({ data: [] }),
    admin
      .from("safety_point_comments")
      .select("id, reviewer_name, reviewer_contact, comment, created_at")
      .eq("point_id", point.id)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const checklistItems = itemsResult.data ?? [];
  const comments = (commentsResult.data ?? []) as SafetyPointCommentRecord[];

  return (
    <div className="page-stack compact-page-stack">
      <header className="page-header module-page-header">
        <div>
          <p className="eyebrow">Seguridad ocupacional</p>
          <h1>{point.name}</h1>
          <p>{point.location ?? "Punto de inspección"} · Código {point.code}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <Link className="secondary-button" href={pdfHref} target="_blank">Descargar PDF</Link>
            <Link className="secondary-button" href={excelHref} target="_blank">Descargar Excel</Link>
          </div>
        </div>
      </header>

      <section className="content-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Lectura</p><h2>Lista de referencia</h2></div>
        </div>
        <p>{checklistTitle ? `Lista asignada: ${checklistTitle}` : "Este punto no tiene lista asignada."}</p>
        {checklistItems.length ? (
          <ol className="inspection-question-list">
            {checklistItems.map((item) => (
              <li className="inspection-question" key={item.id}>
                <strong>{item.prompt}</strong>
              </li>
            ))}
          </ol>
        ) : (
          <p className="form-message error">No hay preguntas configuradas para este punto.</p>
        )}
      </section>

      <section className="content-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Observaciones</p><h2>Comentar sin cuenta</h2></div>
        </div>
        {statusMessage ? (
          <p className={statusMessage.error ? "form-message error" : "form-message"}>{statusMessage.text}</p>
        ) : null}
        <form action="/api/public/safety-points/comments" className="hr-compact-form" method="post">
          <input name="code" type="hidden" value={normalizedCode} />
          <input name="return_to" type="hidden" value={`/p/${normalizedCode}`} />
          <label>
            Nombre
            <input maxLength={120} name="reviewer_name" required />
          </label>
          <label>
            Contacto (opcional)
            <input maxLength={120} name="reviewer_contact" placeholder="Teléfono o correo" />
          </label>
          <label>
            Comentario
            <textarea maxLength={1500} name="comment" required rows={4} />
          </label>
          <button className="save-button" type="submit">Enviar comentario</button>
        </form>
      </section>

      <section className="content-panel">
        <div className="section-heading">
          <div><p className="eyebrow">Bitácora</p><h2>Comentarios recientes</h2></div>
        </div>
        {comments.length ? (
          <div className="hr-record-list">
            {comments.map((comment) => (
              <article className="inspection-entry" key={comment.id}>
                <div>
                  <strong>{comment.reviewer_name}</strong>
                  <span>{new Date(comment.created_at).toLocaleString("es")}</span>
                </div>
                <small>{comment.reviewer_contact ?? "Sin contacto"}</small>
                <p>{comment.comment}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h2>Sin comentarios</h2>
            <p>Los comentarios públicos se mostrarán aquí.</p>
          </div>
        )}
      </section>
    </div>
  );
}
