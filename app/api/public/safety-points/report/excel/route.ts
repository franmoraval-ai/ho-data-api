import * as XLSX from "xlsx";

import { getCurrentMembershipContext } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { fetchSafetyPointReportData } from "@/lib/safety/report-data";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const companyId = (url.searchParams.get("company_id") ?? "").trim();
  if (!companyId) {
    return new Response("company_id is required", { status: 400 });
  }

  const membershipContext = await getCurrentMembershipContext();
  if (!membershipContext) {
    return new Response("Unauthorized", { status: 401 });
  }

  const canReadCompany = membershipContext.current.isInternal
    ? canManageClientPortfolio(membershipContext.current.role, true)
    : membershipContext.memberships.some(
        (membership) => membership.companyId === companyId && !membership.isInternal
      );

  if (!canReadCompany) {
    return new Response("Forbidden", { status: 403 });
  }

  const admin = createAdminClient();

  let report;
  try {
    report = await fetchSafetyPointReportData(
      admin,
      url.searchParams.get("code"),
      companyId
    );
  } catch (error) {
    console.error("Safety point Excel report failed", error);
    return new Response("Failed to load report", { status: 500 });
  }

  if (report.status === "invalid_code") return new Response("Missing or invalid code", { status: 400 });
  if (report.status === "invalid_company") return new Response("Invalid company_id", { status: 400 });
  if (report.status === "not_found") return new Response("Point not found", { status: 404 });
  if (report.status === "ambiguous") return new Response("Ambiguous code. Provide company_id.", { status: 409 });

  const { data } = report;
  const workbook = XLSX.utils.book_new();

  const summaryRows = [
    { campo: "Punto", valor: data.point.name },
    { campo: "Codigo", valor: data.point.code },
    { campo: "Ubicacion", valor: data.point.location ?? "No especificada" },
    { campo: "Lista", valor: data.point.checklistTitle ?? "Sin lista asignada" },
    { campo: "Generado", valor: new Date().toLocaleString("es") },
  ];

  const checklistRows = data.checklistItems.length
    ? data.checklistItems
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((item, index) => ({ numero: index + 1, pregunta: item.prompt }))
    : [{ numero: "", pregunta: "No hay preguntas configuradas" }];

  const inspectionRows = data.inspections.length
    ? data.inspections.map((inspection) => ({
      fecha: new Date(inspection.inspectedAt).toLocaleString("es"),
      resultado: inspection.result,
      notas: inspection.notes ?? "",
    }))
    : [{ fecha: "", resultado: "", notas: "Sin inspecciones registradas" }];

  const commentRows = data.comments.length
    ? data.comments.map((comment) => ({
      fecha: new Date(comment.createdAt).toLocaleString("es"),
      nombre: comment.reviewerName,
      contacto: comment.reviewerContact ?? "",
      comentario: comment.comment,
    }))
    : [{ fecha: "", nombre: "", contacto: "", comentario: "Sin comentarios registrados" }];

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), "Resumen");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(checklistRows), "Lista");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(inspectionRows), "Inspecciones");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(commentRows), "Comentarios");

  const bytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const body = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const filename = `punto-${data.point.code}-reporte.xlsx`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
