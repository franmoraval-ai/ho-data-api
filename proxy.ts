import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  getApplicationOrigin,
  getCanonicalPublicPath,
  getPublicRewrite,
  isApplicationPath,
  isPublicHostname,
} from "@/lib/hostname-routing";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const hostname = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const canonicalPublicPath = getCanonicalPublicPath(request.nextUrl.pathname);

  if (canonicalPublicPath) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = isPublicHostname(hostname) ? canonicalPublicPath : "/";
    return NextResponse.redirect(redirectUrl);
  }

  if (isPublicHostname(hostname)) {
    const rewritePath = getPublicRewrite(request.nextUrl.pathname);
    if (rewritePath) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = rewritePath;
      return NextResponse.rewrite(rewriteUrl);
    }

    if (isApplicationPath(request.nextUrl.pathname)) {
      return NextResponse.redirect(
        new URL(
          `${request.nextUrl.pathname}${request.nextUrl.search}`,
          getApplicationOrigin(hostname, request.nextUrl.origin)
        )
      );
    }
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/",
    "/privacidad",
    "/terminos",
    "/site/:path*",
    "/login",
    "/dashboard/:path*",
    "/prospects/:path*",
    "/clients/:path*",
    "/analytics/:path*",
    "/products/:path*",
    "/notifications/:path*",
    "/modules/:path*",
    "/leads/:path*",
    "/conversations/:path*",
    "/contacts/:path*",
    "/settings/:path*",
  ],
};
