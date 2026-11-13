import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { canManageCases } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  SafetyInspectionsWorkspace,
  type SafetyInspectionPoint,
  type SafetyInspectionRecord,
} from "@/app/(panel)/modules/[slug]/safety-inspections-workspace";

export default async function SafetyPointPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (membership.isInternal) redirect("/dashboard");

  const { code } = await params;
  const normalizedCode = String(code ?? "").trim().toLowerCase();

  const supabase = await createClient();
  const { data: point } = await supabase
    .from("safety_points")
    .select("id, name, code, location, checklist_id, active, safety_checklists(title)")
    .eq("company_id", membership.companyId)
    .eq("code", normalizedCode)
    .eq("active", true)
    .maybeSingle();

  if (!point) {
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

  const [itemsResult, inspectionsResult] = await Promise.all([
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

  const relation = Array.isArray(point.safety_checklists)
    ? point.safety_checklists[0]
    : point.safety_checklists;
  const selectedPoint: SafetyInspectionPoint = {
    id: point.id,
    name: point.name,
    code: point.code,
    location: point.location,
    checklist_title: relation?.title ?? null,
    questions: (itemsResult.data ?? []).map((item) => ({
      id: item.id,
      prompt: item.prompt,
      position: item.position,
    })),
  };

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
        </div>
      </header>
      <SafetyInspectionsWorkspace
        canSubmit={canManageCases(membership.role)}
        initialPointId={point.id}
        inspections={inspections}
        lockedPoint
        points={[selectedPoint]}
      />
    </div>
  );
}
