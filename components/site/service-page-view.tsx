import { ArrowRight, Cctv, Check, Network, ShieldCheck, Sparkles, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs } from "./breadcrumbs";
import { JsonLd } from "./json-ld";
import { MediaSlot } from "./media-slot";
import { PageEvent } from "./page-event";
import { SiteShell } from "./site-shell";
import { DiagnosticLink, WhatsAppLink } from "./whatsapp-cta";
import { faqJsonLd, serviceJsonLd } from "@/lib/site/seo";
import { getServicePage, type Availability, type ServicePage, type ServiceSlug } from "@/lib/site/services";

const serviceIcons: Record<ServiceSlug, LucideIcon> = {
  cctv: Cctv,
  "seguridad-electronica": ShieldCheck,
  redes: Network,
  "seguridad-inteligente": Sparkles,
  mantenimiento: Wrench,
};

const availabilityLabels: Record<Availability, string> = {
  disponible: "Disponible hoy",
  "a-medida": "A medida",
  evaluacion: "En exploración",
};

export function ServicePageView({ page }: { page: ServicePage }) {
  const Icon = serviceIcons[page.slug];
  const related = page.related.map(getServicePage);
  const eventParams = { service: page.slug, page: page.path };

  return (
    <SiteShell>
      <PageEvent name="service_view" params={eventParams} />
      <JsonLd data={serviceJsonLd(page)} />
      <JsonLd data={faqJsonLd(page.faqs)} />

      <section className="page-hero">
        <div className="page-hero-copy">
          <Breadcrumbs crumbs={[{ name: "Inicio", path: "/" }, { name: "Soluciones", path: "/soluciones" }, { name: page.navLabel, path: page.path }]} />
          <p className="site-kicker">{page.kicker}</p>
          <h1>{page.h1}</h1>
          <p className="page-lead">{page.lead}</p>
          <div className="site-actions">
            <WhatsAppLink topic={page.topic} location="hero">Consultar por WhatsApp</WhatsAppLink>
            <DiagnosticLink location="hero">Solicitar diagnóstico técnico</DiagnosticLink>
          </div>
        </div>
        <MediaSlot tag={page.media} icon={<Icon size={56} strokeWidth={1.25} />} />
      </section>

      <section className="content-section">
        <div className="content-heading"><p className="site-kicker">Descripción del servicio</p><h2>Qué hacemos y cómo lo abordamos</h2></div>
        <div className="prose-block">{page.description.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
      </section>

      {page.availability && (
        <section className="content-section availability-section" aria-labelledby="disponibilidad">
          <div className="content-heading"><p className="site-kicker">Alcance real</p><h2 id="disponibilidad">Qué existe hoy y qué se desarrolla a medida</h2></div>
          <div className="availability-grid">
            {page.availability.map((group) => (
              <article className={`availability-card ${group.status}`} key={group.title}>
                <span className="availability-tag">{availabilityLabels[group.status]}</span>
                <h3>{group.title}</h3>
                <p>{group.description}</p>
                <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            ))}
          </div>
          {page.notice && <p className="platform-notice">{page.notice}</p>}
        </section>
      )}

      <section className="content-section">
        <div className="content-heading"><p className="site-kicker">Problemas que resolvemos</p><h2>Situaciones que vemos con frecuencia</h2></div>
        <div className="info-grid">
          {page.problems.map((problem) => (
            <article className="info-card" key={problem.title}><h3>{problem.title}</h3><p>{problem.text}</p></article>
          ))}
        </div>
      </section>

      <section className="content-section tinted" id="servicios">
        <div className="content-heading"><p className="site-kicker">Servicios disponibles</p><h2>Alcance del servicio</h2></div>
        <ul className="service-list">
          {page.services.map((service) => (
            <li key={service.title}><Check aria-hidden="true" size={16} /><div><h3>{service.title}</h3><p>{service.text}</p></div></li>
          ))}
        </ul>
      </section>

      {page.sections?.map((section) => (
        <section className="content-section" id={section.id} key={section.id} aria-labelledby={`${section.id}-titulo`}>
          <div className="content-heading">
            <p className="site-kicker">{section.kicker}</p>
            <h2 id={`${section.id}-titulo`}>{section.title}</h2>
            {section.intro && <p className="content-intro">{section.intro}</p>}
          </div>
          {section.groups && (
            <div className="detail-grid">
              {section.groups.map((group) => (
                <article className="detail-card" key={group.title}><h3>{group.title}</h3><p>{group.text}</p></article>
              ))}
            </div>
          )}
          {section.checklist && <ul className="benefit-list">{section.checklist.map((item) => <li key={item}>{item}</li>)}</ul>}
          {section.note && <p className="platform-notice">{section.note}</p>}
        </section>
      ))}

      <section className="content-section">
        <div className="content-heading"><p className="site-kicker">Beneficios empresariales</p><h2>Qué obtiene su empresa</h2></div>
        <ul className="benefit-list">{page.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
      </section>

      <section className="content-section tinted">
        <div className="content-heading"><p className="site-kicker">Metodología de trabajo</p><h2>Cómo trabajamos</h2></div>
        <ol className="method-steps">
          {page.method.map((step) => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}
        </ol>
      </section>

      <section className="content-section" id="preguntas-frecuentes">
        <div className="content-heading"><p className="site-kicker">Preguntas frecuentes</p><h2>Preguntas frecuentes</h2></div>
        <div className="faq-list">
          {page.faqs.map((faq) => (
            <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>
          ))}
        </div>
      </section>

      <section className="content-section related-section">
        <div className="content-heading"><p className="site-kicker">Soluciones relacionadas</p><h2>Complementos de este servicio</h2></div>
        <ul className="related-links">
          {related.map((item) => (
            <li key={item.slug}><Link href={item.path}>{item.navLabel}<ArrowRight aria-hidden="true" size={15} /></Link></li>
          ))}
        </ul>
      </section>

      <section className="cta-band">
        <h2>Solicite una evaluación y una cotización personalizada.</h2>
        <p>Le ayudamos a entender el estado actual de su sistema y a definir el alcance adecuado para su empresa.</p>
        <div className="site-actions">
          <DiagnosticLink location="cta-final" className="site-button primary">Solicitar diagnóstico técnico</DiagnosticLink>
          <WhatsAppLink topic={page.topic} location="cta-final" className="site-button secondary light">Consultar por WhatsApp</WhatsAppLink>
        </div>
      </section>
    </SiteShell>
  );
}
