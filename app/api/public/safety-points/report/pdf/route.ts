import { PDFDocument, PDFFont, StandardFonts } from "pdf-lib";

import { getCurrentMembershipContext } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { fetchSafetyPointReportData } from "@/lib/safety/report-data";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function wrapText(text: string, maxWidth: number, font: PDFFont, fontSize: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  if (!lines.length) lines.push("");
  return lines;
}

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
    console.error("Safety point PDF report failed", error);
    return new Response("Failed to load report", { status: 500 });
  }

  if (report.status === "invalid_code") return new Response("Missing or invalid code", { status: 400 });
  if (report.status === "invalid_company") return new Response("Invalid company_id", { status: 400 });
  if (report.status === "not_found") return new Response("Point not found", { status: 404 });
  if (report.status === "ambiguous") return new Response("Ambiguous code. Provide company_id.", { status: 409 });

  const { data } = report;
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageSize: [number, number] = [595, 842];
  const margin = 42;
  const contentWidth = pageSize[0] - margin * 2;
  const titleSize = 18;
  const headingSize = 13;
  const bodySize = 10;
  const lineGap = 5;

  let page = pdfDoc.addPage(pageSize);
  let y = pageSize[1] - margin;

  const ensureSpace = (heightNeeded: number) => {
    if (y - heightNeeded < margin) {
      page = pdfDoc.addPage(pageSize);
      y = pageSize[1] - margin;
    }
  };

  const drawLines = (lines: string[], font: PDFFont, size: number) => {
    const lineHeight = size + lineGap;
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: margin, y, size, font });
      y -= lineHeight;
    }
  };

  const drawParagraph = (text: string, font: PDFFont, size: number, prefix = "") => {
    const prefixWidth = prefix ? regular.widthOfTextAtSize(prefix, size) : 0;
    const wrapped = wrapText(text, contentWidth - prefixWidth, font, size);

    if (!prefix) {
      drawLines(wrapped, font, size);
      return;
    }

    const first = wrapped[0] ?? "";
    ensureSpace(size + lineGap);
    page.drawText(prefix, { x: margin, y, size, font: regular });
    page.drawText(first, { x: margin + prefixWidth, y, size, font });
    y -= size + lineGap;

    for (const line of wrapped.slice(1)) {
      ensureSpace(size + lineGap);
      page.drawText(line, { x: margin + prefixWidth, y, size, font });
      y -= size + lineGap;
    }
  };

  drawLines(["Reporte de punto NFC"], bold, titleSize);
  y -= 6;
  drawLines([
    `Punto: ${data.point.name}`,
    `Codigo: ${data.point.code}`,
    `Ubicacion: ${data.point.location ?? "No especificada"}`,
    `Lista: ${data.point.checklistTitle ?? "Sin lista asignada"}`,
    `Generado: ${new Date().toLocaleString("es")}`,
  ], regular, bodySize);

  y -= 8;
  drawLines(["Lista de referencia"], bold, headingSize);
  if (data.checklistItems.length) {
    for (const item of data.checklistItems) {
      drawParagraph(item.prompt, regular, bodySize, "- ");
    }
  } else {
    drawLines(["No hay preguntas configuradas."], regular, bodySize);
  }

  y -= 8;
  drawLines(["Inspecciones recientes"], bold, headingSize);
  if (data.inspections.length) {
    for (const inspection of data.inspections) {
      drawLines([
        `${new Date(inspection.inspectedAt).toLocaleString("es")} | Resultado: ${inspection.result}`,
      ], regular, bodySize);
      if (inspection.notes) drawParagraph(`Notas: ${inspection.notes}`, regular, bodySize);
      y -= 3;
    }
  } else {
    drawLines(["Sin inspecciones registradas."], regular, bodySize);
  }

  y -= 8;
  drawLines(["Comentarios"], bold, headingSize);
  if (data.comments.length) {
    for (const comment of data.comments) {
      drawLines([
        `${new Date(comment.createdAt).toLocaleString("es")} | ${comment.reviewerName}`,
        `Contacto: ${comment.reviewerContact ?? "Sin contacto"}`,
      ], regular, bodySize);
      drawParagraph(comment.comment, regular, bodySize, "- ");
      y -= 3;
    }
  } else {
    drawLines(["Sin comentarios registrados."], regular, bodySize);
  }

  const bytes = await pdfDoc.save();
  const pdfBytes = Uint8Array.from(bytes);
  const body = new Blob([pdfBytes], { type: "application/pdf" });
  const filename = `punto-${data.point.code}-reporte.pdf`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
