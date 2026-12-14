import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { PageEvent } from "@/components/site/page-event";
import { PillarIconView } from "@/components/site/pillar-icon";
import { SiteShell } from "@/components/site/site-shell";
import { TrackedLink } from "@/components/site/tracked-link";
import { DiagnosticLink, WhatsAppLink } from "@/components/site/whatsapp-cta";
import { pillars } from "@/lib/site/pillars";
import { buildPageMetadata } from "@/lib/site/seo";

export const metadata = buildPageMetadata({
  title: "Soluciones tecnológicas para empresas en Costa Rica",
  description: "Automatización, analítica de datos, inteligencia artificial, seguridad electrónica e infraestructura de redes para empresas en Costa Rica.",
  path: "/soluciones",
  keywords: ["automatización empresarial Costa Rica", "inteligencia artificial para empresas", "seguridad electrónica Costa Rica", "instalación de redes empresariales"],
});

export default function SolutionsPage() {
  return (
    <SiteShell>
      <PageEvent name="service_view" params={{ service: "soluciones", page: "/soluciones" }} />
      <section className="page-hero single">
        <div className="page-hero-copy">
          <Breadcrumbs crumbs={[{ name: "Inicio", path: "/" }, { name: "Soluciones", path: "/soluciones" }]} />
          <p className="site-kicker">Soluciones</p>
          <h1>Software, hardware y conectividad trabajando en conjunto.</h1>
          <p className="page-lead">HO Data integra automatización, analítica, inteligencia artificial, seguridad electrónica e infraestructura de redes para que su empresa opere de forma más eficiente, segura e inteligente.</p>
          <div className="site-actions">
            <DiagnosticLink location="hero" className="site-button primary">Solicitar diagnóstico técnico</DiagnosticLink>
            <WhatsAppLink topic="general" location="hero" className="site-button secondary">Consultar por WhatsApp</WhatsAppLink>
          </div>
        </div>
      </section>

      {pillars.map((pillar) => (
        <section className="pillar-detail" id={pillar.id} key={pillar.id} aria-labelledby={`${pillar.id}-title`}>
          <div className="pillar-detail-head">
            <span>{pillar.number}</span>
            <PillarIconView name={pillar.icon} size={26} />
            <h2 id={`${pillar.id}-title`}>{pillar.title}</h2>
            <p>{pillar.copy}</p>
          </div>
          <ul className="pillar-items">
            {pillar.items.map((item) => <li key={item}><Check aria-hidden="true" size={15} />{item}</li>)}
          </ul>
          <div className="pillar-detail-actions">
            {pillar.href.startsWith("/soluciones#") ? null : (
              <TrackedLink href={pillar.href} className="site-button secondary" event="service_click" params={{ service: pillar.id, location: "soluciones" }}>
                {pillar.cta}<ArrowRight aria-hidden="true" size={16} />
              </TrackedLink>
            )}
            <WhatsAppLink topic={pillar.topic} location={`soluciones-${pillar.id}`} className="site-button primary">Consultar por WhatsApp</WhatsAppLink>
          </div>
        </section>
      ))}

      <section className="content-section related-section">
        <div className="content-heading"><p className="site-kicker">Más información</p><h2>Seguridad inteligente y mantenimiento</h2></div>
        <ul className="related-links">
          <li><Link href="/seguridad-inteligente">Seguridad inteligente<ArrowRight aria-hidden="true" size={15} /></Link></li>
          <li><Link href="/mantenimiento">Mantenimiento y soporte<ArrowRight aria-hidden="true" size={15} /></Link></li>
          <li><Link href="/cctv">CCTV<ArrowRight aria-hidden="true" size={15} /></Link></li>
          <li><Link href="/lab">HO Data LAB<ArrowRight aria-hidden="true" size={15} /></Link></li>
        </ul>
      </section>
    </SiteShell>
  );
}
