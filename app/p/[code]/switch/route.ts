import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { ACTIVE_COMPANY_COOKIE, getCurrentMembershipContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const membershipContext = await getCurrentMembershipContext();
  if (!membershipContext) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { code } = await context.params;
  const normalizedCode = String(code ?? "").trim().toLowerCase();
  const companyId = request.nextUrl.searchParams.get("company_id")?.trim() ?? "";
  const canUseCompany = membershipContext.memberships.some(
    (membership) => membership.companyId === companyId && !membership.isInternal
  );

  const fallbackUrl = new URL(`/p/${encodeURIComponent(normalizedCode)}`, request.url);
  if (!canUseCompany) {
    return NextResponse.redirect(fallbackUrl);
  }

  const supabase = await createClient();
  const { data: point } = await supabase
    .from("safety_points")
    .select("id")
    .eq("company_id", companyId)
    .eq("code", normalizedCode)
    .eq("active", true)
    .maybeSingle();

  if (!point) {
    return NextResponse.redirect(fallbackUrl);
  }

  const response = NextResponse.redirect(fallbackUrl);
  response.cookies.set(ACTIVE_COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return response;
}
