import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/",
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
