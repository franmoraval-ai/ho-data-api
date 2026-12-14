import type { Metadata } from "next";

import "./site.css";
import "./site-extended.css";

const title = "HO Data | Tecnología, datos, seguridad electrónica e IA en Costa Rica";
const description = "HO Data integra automatización, analítica de datos, inteligencia artificial, seguridad electrónica e infraestructura de redes para empresas en Costa Rica.";

export const metadata: Metadata = {
  metadataBase: new URL("https://hodatalab.com"),
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_CR",
    url: "https://hodatalab.com",
    siteName: "HO Data",
    title,
    description,
  },
  twitter: { card: "summary", title, description },
};

export default function PublicSiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}