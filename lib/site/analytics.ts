export const analyticsEvents = [
  "service_view",
  "service_click",
  "whatsapp_click",
  "diagnostic_request",
  "platform_login_click",
  "article_view",
  "article_share",
] as const;

export type AnalyticsEventName = (typeof analyticsEvents)[number];

// Lista cerrada: impide registrar datos personales o texto libre.
const allowedParams = ["page", "service", "location", "topic", "article", "channel"] as const;
export type AnalyticsParams = Partial<Record<(typeof allowedParams)[number], string>>;

const safeValue = /^[a-z0-9/][a-z0-9/_#.-]{0,79}$/;

export function sanitizeAnalyticsParams(params: Record<string, unknown> = {}): AnalyticsParams {
  const clean: AnalyticsParams = {};
  for (const key of allowedParams) {
    const value = params[key];
    if (typeof value === "string" && safeValue.test(value)) clean[key] = value;
  }
  return clean;
}

type AnalyticsWindow = Window & { dataLayer?: unknown[] };

// No hay proveedor instalado: el evento se publica en el navegador y en dataLayer solo si ya existe.
export function trackEvent(name: AnalyticsEventName, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const detail = { name, params: sanitizeAnalyticsParams(params) };
  window.dispatchEvent(new CustomEvent("hodata:analytics", { detail }));
  const layer = (window as AnalyticsWindow).dataLayer;
  if (Array.isArray(layer)) layer.push({ event: name, ...detail.params });
}
