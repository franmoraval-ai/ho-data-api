import type { Metadata } from "next";

import "./site.css";

const description = "HO Data ayuda a empresas a automatizar procesos, centralizar información y convertir sus datos en decisiones mediante analítica e inteligencia artificial.";

export const metadata: Metadata = {
  metadataBase: new URL("https://hodatalab.com"),
  title: { absolute: "HO Data | Automatización, Datos e Inteligencia Artificial" },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_CR",
    url: "https://hodatalab.com",
    siteName: "HO Data",
    title: "HO Data | Automatización, Datos e Inteligencia Artificial",
    description,
  },
};

export default function PublicSiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}