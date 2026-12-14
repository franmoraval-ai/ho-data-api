import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";
import { TrackedLink } from "./tracked-link";
import { contactEmails, platformPath, siteSlogan } from "@/lib/site/config";
import { solutionNavLinks } from "@/lib/site/pillars";
import { buildWhatsAppUrl } from "@/lib/site/whatsapp";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div><BrandLogo inverted /><p>{siteSlogan}</p></div>
      <div>
        <nav aria-label="Soluciones">
          <h2>Soluciones</h2>
          {solutionNavLinks.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
        </nav>
        <nav aria-label="Recursos">
          <h2>Recursos</h2>
          <Link href="/lab">HO Data LAB</Link>
          <Link href="/privacidad">Privacidad</Link>
          <Link href="/terminos">Términos</Link>
        </nav>
        <nav aria-label="Contacto">
          <h2>Contacto</h2>
          <TrackedLink external href={buildWhatsAppUrl("general")} event="whatsapp_click" params={{ topic: "general", location: "footer" }}>WhatsApp</TrackedLink>
          <a href={`mailto:${contactEmails.info}`}>Información</a>
          <a href={`mailto:${contactEmails.support}`}>Soporte</a>
          <TrackedLink plain href={platformPath} event="platform_login_click" params={{ location: "footer" }}>Ingresar a la plataforma</TrackedLink>
        </nav>
      </div>
      <span>© {new Date().getFullYear()} HO Data</span>
    </footer>
  );
}
