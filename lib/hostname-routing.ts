export const applicationOrigin = "https://app.hodatalab.com";

const publicHosts = new Set([
  "hodatalab.com",
  "www.hodatalab.com",
  "hodatalab.localhost",
  "www.hodatalab.localhost",
]);

const publicRewrites: Record<string, string> = {
  "/": "/site",
  "/privacidad": "/site/privacidad",
  "/terminos": "/site/terminos",
  "/soluciones": "/site/soluciones",
  "/cctv": "/site/cctv",
  "/seguridad-electronica": "/site/seguridad-electronica",
  "/redes": "/site/redes",
  "/seguridad-inteligente": "/site/seguridad-inteligente",
  "/mantenimiento": "/site/mantenimiento",
  "/lab": "/site/lab",
};

const labArticlePath = /^\/lab\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

const applicationPaths = [
  "/analytics",
  "/clients",
  "/contacts",
  "/conversations",
  "/dashboard",
  "/forgot-password",
  "/leads",
  "/login",
  "/modules",
  "/notifications",
  "/products",
  "/prospects",
  "/settings",
  "/webhooks",
];

export function normalizeHostname(value: string | null) {
  return (value ?? "").trim().toLowerCase().split(":")[0];
}

export function isPublicHostname(value: string | null) {
  return publicHosts.has(normalizeHostname(value));
}

export function getApplicationOrigin(hostname: string | null, requestOrigin: string) {
  if (normalizeHostname(hostname).endsWith(".localhost")) {
    const localOrigin = new URL(requestOrigin);
    localOrigin.hostname = "app.localhost";
    return localOrigin.origin;
  }

  return applicationOrigin;
}

export function getPublicRewrite(pathname: string) {
  if (labArticlePath.test(pathname)) return `/site${pathname}`;
  return publicRewrites[pathname] ?? null;
}

export function getCanonicalPublicPath(pathname: string) {
  if (pathname.startsWith("/site/") && labArticlePath.test(pathname.slice(5))) {
    return pathname.slice(5);
  }
  const entry = Object.entries(publicRewrites).find(([, internalPath]) =>
    pathname === internalPath
  );
  return entry?.[0] ?? null;
}

export function isApplicationPath(pathname: string) {
  return applicationPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}