import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { ACTIVE_COMPANY_COOKIE, getCurrentMembershipContext } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const membershipContext = await getCurrentMembershipContext();
  if (!membershipContext) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { code } = await context.params;
  const companyId = request.nextUrl.searchParams.get("company_id")?.trim() ?? "";
  const target = request.nextUrl.searchParams.get("to")?.trim();
  const canUseCompany = membershipContext.memberships.some(
    (membership) => membership.companyId === companyId && !membership.isInternal
  );

  const redirectPath =
    target === "dashboard"
      ? "/dashboard"
      : target === "points"
        ? "/modules/puntos-nfc"
        : `/p/${encodeURIComponent(code)}`;

  const fallbackUrl = new URL(redirectPath, request.url);
  if (!canUseCompany) {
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
