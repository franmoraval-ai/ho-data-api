import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SafetyPointReportData = {
  point: {
    id: string;
    companyId: string;
    name: string;
    code: string;
    location: string | null;
    checklistTitle: string | null;
  };
  checklistItems: Array<{ prompt: string; position: number }>;
  inspections: Array<{ inspectedAt: string; result: string; notes: string | null }>;
  comments: Array<{
    reviewerName: string;
    reviewerContact: string | null;
    comment: string;
    createdAt: string;
  }>;
};

export type SafetyPointReportResult =
  | { status: "ok"; code: string; data: SafetyPointReportData }
  | { status: "invalid_code" }
  | { status: "invalid_company" }
  | { status: "not_found" }
  | { status: "ambiguous" };

type PointRow = {
  id: string;
  company_id: string;
  name: string;
  code: string;
  location: string | null;
  checklist_id: string | null;
  safety_checklists: { title?: string } | Array<{ title?: string }> | null;
};

export function normalizeSafetyPointCode(value: string | null) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function getChecklistTitle(value: PointRow["safety_checklists"]) {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation?.title ?? null;
}

export async function fetchSafetyPointReportData(
  admin: SupabaseClient,
  rawCode: string | null,
  companyId?: string | null
): Promise<SafetyPointReportResult> {
  const code = normalizeSafetyPointCode(rawCode);
  if (!code) return { status: "invalid_code" };

  const targetCompanyId = (companyId ?? "").trim();
  if (targetCompanyId && !uuidPattern.test(targetCompanyId)) {
    return { status: "invalid_company" };
  }

  let pointQuery = admin
    .from("safety_points")
    .select("id, company_id, name, code, location, checklist_id, safety_checklists(title)")
    .eq("code", code)
    .eq("active", true)
    .limit(2);

  if (targetCompanyId) {
    pointQuery = pointQuery.eq("company_id", targetCompanyId);
  }

  const { data: points, error: pointError } = await pointQuery;
  if (pointError) {
    throw new Error(`point_lookup_failed:${pointError.message}`);
  }

  const pointRows = (points ?? []) as PointRow[];
  if (!pointRows.length) return { status: "not_found" };
  if (pointRows.length > 1) return { status: "ambiguous" };

  const point = pointRows[0];
  const checklistTitle = getChecklistTitle(point.safety_checklists);

  const [itemsResult, inspectionsResult, commentsResult] = await Promise.all([
    point.checklist_id
      ? admin
        .from("safety_checklist_items")
        .select("prompt, position")
        .eq("checklist_id", point.checklist_id)
        .order("position", { ascending: true })
      : Promise.resolve({ data: [] as Array<{ prompt: string; position: number }>, error: null }),
    admin
      .from("safety_inspections")
      .select("inspected_at, result, notes")
      .eq("company_id", point.company_id)
      .eq("point_id", point.id)
      .order("inspected_at", { ascending: false })
      .limit(100),
    admin
      .from("safety_point_comments")
      .select("reviewer_name, reviewer_contact, comment, created_at")
      .eq("company_id", point.company_id)
      .eq("point_id", point.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (itemsResult.error || inspectionsResult.error || commentsResult.error) {
    throw new Error(
      `point_detail_lookup_failed:${itemsResult.error?.message ?? ""}|${inspectionsResult.error?.message ?? ""}|${commentsResult.error?.message ?? ""}`
    );
  }

  return {
    status: "ok",
    code,
    data: {
      point: {
        id: point.id,
        companyId: point.company_id,
        name: point.name,
        code: point.code,
        location: point.location,
        checklistTitle,
      },
      checklistItems: (itemsResult.data ?? []).map((item) => ({
        prompt: item.prompt,
        position: item.position,
      })),
      inspections: (inspectionsResult.data ?? []).map((item) => ({
        inspectedAt: item.inspected_at,
        result: item.result,
        notes: item.notes,
      })),
      comments: (commentsResult.data ?? []).map((item) => ({
        reviewerName: item.reviewer_name,
        reviewerContact: item.reviewer_contact,
        comment: item.comment,
        createdAt: item.created_at,
      })),
    },
  };
}
