import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

function normalizeCode(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function withStatus(path: string, status: string) {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}comment=${encodeURIComponent(status)}`;
}

function safeReturnPath(value: FormDataEntryValue | null, code: string) {
  const fallback = `/p/${encodeURIComponent(code)}`;
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (!trimmed.startsWith(`/p/${encodeURIComponent(code)}`)) return fallback;
  return trimmed;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const code = normalizeCode(formData.get("code"));
  const returnPath = safeReturnPath(formData.get("return_to"), code);

  if (!code) {
    return NextResponse.redirect(new URL(withStatus("/login", "invalid-code"), request.url));
  }

  const reviewerName = String(formData.get("reviewer_name") ?? "").trim();
  const reviewerContactRaw = String(formData.get("reviewer_contact") ?? "").trim();
  const reviewerContact = reviewerContactRaw ? reviewerContactRaw.slice(0, 120) : null;
  const comment = String(formData.get("comment") ?? "").trim();

  if (reviewerName.length < 2 || reviewerName.length > 120 || comment.length < 3 || comment.length > 1500) {
    return NextResponse.redirect(new URL(withStatus(returnPath, "invalid-data"), request.url));
  }

  const admin = createAdminClient();
  const { data: points, error: pointError } = await admin
    .from("safety_points")
    .select("id, company_id")
    .eq("code", code)
    .eq("active", true)
    .limit(2);

  if (pointError) {
    console.error("Public safety point comment lookup failed", {
      code: pointError.code,
      message: pointError.message,
    });
    return NextResponse.redirect(new URL(withStatus(returnPath, "error"), request.url));
  }

  if (!points?.length) {
    return NextResponse.redirect(new URL(withStatus(returnPath, "not-found"), request.url));
  }

  if (points.length > 1) {
    return NextResponse.redirect(new URL(withStatus(returnPath, "ambiguous"), request.url));
  }

  const point = points[0];
  const { error: insertError } = await admin.from("safety_point_comments").insert({
    company_id: point.company_id,
    point_id: point.id,
    reviewer_name: reviewerName,
    reviewer_contact: reviewerContact,
    comment,
    source: "nfc-public",
    metadata: {},
  });

  if (insertError) {
    console.error("Public safety point comment insert failed", {
      code: insertError.code,
      message: insertError.message,
    });
    return NextResponse.redirect(new URL(withStatus(returnPath, "error"), request.url));
  }

  return NextResponse.redirect(new URL(withStatus(returnPath, "ok"), request.url));
}
