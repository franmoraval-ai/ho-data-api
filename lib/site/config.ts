export const siteUrl = "https://hodatalab.com";
export const siteName = "HO Data";
export const siteSlogan = "Datos que impulsan decisiones.";
export const platformPath = "/login";

// Número comercial vigente; el formato es internacional sin signos.
export const whatsappNumber = "50686060379";

export const contactEmails = {
  sales: "ventas@hodatalab.com",
  info: "info@hodatalab.com",
  support: "soporte@hodatalab.com",
} as const;

// Datos tomados de la política de privacidad vigente.
export const organization = {
  legalName: "Los Halcones del Oriente Seguridad Internacional Sociedad Anónima",
  taxId: "3-101-633301",
  locality: "Santa Ana",
  region: "San José",
  country: "CR",
} as const;

export function absoluteUrl(path: string) {
  return path === "/" ? siteUrl : `${siteUrl}${path}`;
}
