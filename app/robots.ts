import { headers } from "next/headers";
import type { MetadataRoute } from "next";

import { isPublicHostname } from "@/lib/hostname-routing";
import { absoluteUrl } from "@/lib/site/config";

// Solo el sitio comercial se indexa; la plataforma y las vistas previas quedan fuera de buscadores.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");

  if (!isPublicHostname(host)) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/login", "/auth/", "/api/", "/p/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
