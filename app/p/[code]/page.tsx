import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembershipContext } from "@/lib/auth";
import { canManageCases } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  SafetyInspectionsWorkspace,
  type SafetyInspectionPoint,
  type SafetyInspectionRecord,
} from "@/app/(panel)/modules/[slug]/safety-inspections-workspace";

type CompanyModuleLookupRow = {
  company_id: string;
  dashboard_modules:
    | { slug: string }
    | Array<{ slug: string }>
    | null;
};

export default async function SafetyPointPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const membershipContext = await getCurrentMembershipContext();
  if (!membershipContext) redirect("/login");

  const membership = membershipContext.current;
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
    const nonInternalMemberships = membershipContext.memberships
      .filter((item) => !item.isInternal);
    const companyById = new Map(
      nonInternalMemberships.map((item) => [item.companyId, item])
    );
    const candidateCompanyIds = nonInternalMemberships
      .filter((item) => item.companyId !== membership.companyId)
      .map((item) => item.companyId);

    let nfcCompanyIds: string[] = [];
    if (nonInternalMemberships.length) {
      const { data: moduleRows } = await supabase
        .from("company_dashboard_modules")
        .select("company_id, dashboard_modules(slug)")
        .in("company_id", nonInternalMemberships.map((item) => item.companyId))
        .eq("enabled", true);

      nfcCompanyIds = [...new Set(
        ((moduleRows ?? []) as CompanyModuleLookupRow[]).flatMap((row) => {
          const relation = Array.isArray(row.dashboard_modules)
            ? row.dashboard_modules[0]
            : row.dashboard_modules;
          return relation?.slug === "puntos-nfc" ? [row.company_id] : [];
        })
      )];
    }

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

    const preferredPanelCompanyId =
      nfcCompanyIds.length === 1 ? nfcCompanyIds[0] : null;
    const panelHref = preferredPanelCompanyId
      ? `/p/${encodeURIComponent(normalizedCode)}/switch?company_id=${encodeURIComponent(preferredPanelCompanyId)}&to=dashboard`
      : "/dashboard";
    const pointsHref = preferredPanelCompanyId
      ? `/p/${encodeURIComponent(normalizedCode)}/switch?company_id=${encodeURIComponent(preferredPanelCompanyId)}&to=points`
      : "/modules/puntos-nfc";
    const nfcCandidates = nfcCompanyIds
      .map((companyId) => companyById.get(companyId))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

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
            <Link className="save-button" href={panelHref}>Ir al panel</Link>
            <Link className="secondary-button" href={pointsHref}>Ver puntos NFC</Link>
          </div>
          {nfcCandidates.length > 1 ? (
            <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
              <p className="form-message">Empresas con NFC detectadas para tu usuario:</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {nfcCandidates.map((candidate) => (
                  <Link
                    className="secondary-button"
                    href={`/p/${encodeURIComponent(normalizedCode)}/switch?company_id=${encodeURIComponent(candidate.companyId)}&to=points`}
                    key={candidate.companyId}
                  >
                    {candidate.companyName}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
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
