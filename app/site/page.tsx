import {
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  BriefcaseBusiness,
  Cctv,
  Check,
  Database,
  FileInput,
  FormInput,
  Headphones,
  LockKeyhole,
  MessageCircleMore,
  Network,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

import { JsonLd } from "@/components/site/json-ld";
import { MediaSlot } from "@/components/site/media-slot";
import { PillarIconView } from "@/components/site/pillar-icon";
import { SiteShell } from "@/components/site/site-shell";
import { TrackedLink } from "@/components/site/tracked-link";
import { DiagnosticLink, WhatsAppLink } from "@/components/site/whatsapp-cta";
import { contactEmails, platformPath } from "@/lib/site/config";
import { pillars } from "@/lib/site/pillars";
import { organizationJsonLd } from "@/lib/site/seo";

const whatsappBenefits = [
  "Centralización de conversaciones",
  "Automatización de tareas repetitivas",
  "Seguimiento de solicitudes y contactos",
  "Organización de información",
  "Métricas de comunicación",
  "Integración con procesos empresariales",
  "Trazabilidad",
];

const securityCategories = [
  { icon: Cctv, title: "Videovigilancia y CCTV", copy: "Instalación, configuración y mantenimiento de cámaras, DVR y NVR.", href: "/cctv" },
  { icon: ShieldCheck, title: "Control de acceso y seguridad electrónica", copy: "Control de acceso, alarmas y sensores para proteger instalaciones y activos.", href: "/seguridad-electronica" },
  { icon: Network, title: "Infraestructura de redes", copy: "Cableado estructurado, redes PoE, WiFi empresarial y racks organizados.", href: "/redes" },
  { icon: Sparkles, title: "Seguridad inteligente e integraciones", copy: "Eventos, alertas y reportes conectados con automatización, sujetos a evaluación técnica.", href: "/seguridad-inteligente" },
];

const audiences = [
  [UsersRound, "Recursos Humanos"],
  [Boxes, "Operaciones"],
  [Headphones, "Servicio al cliente"],
  [ShieldCheck, "Seguridad"],
  [BriefcaseBusiness, "Ventas"],
  [FileInput, "Administración"],
] as const;

export default function PublicHomePage() {
  return (
    <SiteShell>
      <JsonLd data={organizationJsonLd()} />

      <section className="site-hero" id="inicio">
        <div className="site-hero-copy">
          <p className="site-kicker">Software · hardware · conectividad · inteligencia artificial</p>
          <h1>Datos que impulsan decisiones.</h1>
          <p>Conectamos tecnología, infraestructura e inteligencia artificial para transformar la manera en que su empresa opera, se protege y toma decisiones.</p>
          <div className="site-actions">
            <Link className="site-button primary" href="#soluciones">Conocer soluciones<ArrowRight aria-hidden="true" size={17} /></Link>
            <TrackedLink plain className="site-button secondary" href={platformPath} event="platform_login_click" params={{ location: "hero" }}>Ingresar a la plataforma</TrackedLink>
          </div>
        </div>
        <div className="site-system-visual" role="img" aria-label="Flujo de información empresarial hacia indicadores y acciones">
          <span className="system-grid" aria-hidden="true" />
          <div className="system-source source-one"><MessageCircleMore aria-hidden="true" size={18} /><span>Conversaciones</span><b>Canal activo</b></div>
          <div className="system-source source-two"><Database aria-hidden="true" size={18} /><span>Datos</span><b>Fuentes conectadas</b></div>
          <div className="system-source source-three"><FormInput aria-hidden="true" size={18} /><span>Procesos</span><b>Entradas organizadas</b></div>
          <div className="system-core"><Network aria-hidden="true" size={28} /><span>HO DATA</span><strong>Organización inteligente</strong></div>
          <div className="system-output"><BarChart3 aria-hidden="true" size={19} /><span>Decisión</span><b>Indicadores accionables</b></div>
          <span className="system-line line-one" aria-hidden="true" />
          <span className="system-line line-two" aria-hidden="true" />
          <span className="system-line line-three" aria-hidden="true" />
          <span className="system-line line-output" aria-hidden="true" />
        </div>
        <a className="site-scroll-cue" href="#soluciones">Explorar capacidades<span aria-hidden="true" /></a>
      </section>

      <section className="site-section solutions-section" id="soluciones">
        <div className="site-section-heading">
          <p className="site-kicker">Qué hacemos</p>
          <h2>Tecnología integral alrededor de su operación.</h2>
          <p>Cinco áreas que se complementan: desde los datos y la automatización hasta la infraestructura y los sistemas de seguridad que sostienen el negocio.</p>
        </div>
        <div className="pillars-grid">
          {pillars.map((pillar) => (
            <article className="pillar-card" key={pillar.id}>
              <div className="pillar-card-top"><span>{pillar.number}</span><PillarIconView name={pillar.icon} /></div>
              <h3>{pillar.title}</h3>
              <p>{pillar.copy}</p>
              <ul>{pillar.highlights.map((item) => <li key={item}>{item}</li>)}</ul>
              <TrackedLink className="pillar-card-cta" href={pillar.href} event="service_click" params={{ service: pillar.id, location: "home" }}>
                {pillar.cta}<ArrowRight aria-hidden="true" size={15} />
              </TrackedLink>
            </article>
          ))}
        </div>
      </section>

      <section className="whatsapp-section" id="whatsapp">
        <div className="whatsapp-copy">
          <p className="site-kicker">Comunicación conectada</p>
          <h2>WhatsApp empresarial automatizado</h2>
          <p>Centralice conversaciones, automatice procesos, dé seguimiento a contactos y convierta las interacciones de WhatsApp en información útil para su empresa.</p>
          <p className="platform-disclaimer">HO Data ofrece tecnología para que cada empresa administre sus propias comunicaciones. HO Data no es Meta, WhatsApp ni un representante oficial de estas compañías.</p>
        </div>
        <div className="whatsapp-benefits">
          {whatsappBenefits.map((benefit) => <span key={benefit}><Check aria-hidden="true" size={15} />{benefit}</span>)}
        </div>
      </section>

      <section className="electronic-security-section" id="seguridad-electronica" aria-labelledby="seguridad-electronica-titulo">
        <div className="electronic-security-copy">
          <p className="site-kicker">Seguridad electrónica e infraestructura</p>
          <h2 id="seguridad-electronica-titulo">Seguridad que protege. Tecnología que conecta.</h2>
          <p>Diseñamos soluciones de seguridad electrónica e infraestructura tecnológica que permiten proteger activos, mejorar la conectividad y mantener la continuidad operativa de su empresa.</p>
          <div className="site-actions">
            <DiagnosticLink location="home-seguridad" className="site-button primary">Solicitar diagnóstico técnico</DiagnosticLink>
          </div>
          <MediaSlot tag="CCTV · redes · control de acceso" icon={<Cctv size={44} strokeWidth={1.25} />} />
        </div>
        <ul className="security-category-grid">
          {securityCategories.map(({ icon: Icon, title, copy, href }) => (
            <li key={title}>
              <TrackedLink href={href} event="service_click" params={{ service: href.slice(1), location: "home-seguridad" }}>
                <Icon aria-hidden="true" size={22} />
                <h3>{title}</h3>
                <p>{copy}</p>
                <span>Ver detalle<ArrowRight aria-hidden="true" size={14} /></span>
              </TrackedLink>
            </li>
          ))}
        </ul>
      </section>

      <section className="site-section process-section" id="proceso">
        <div className="site-section-heading compact">
          <p className="site-kicker">Cómo funciona</p>
          <h2>De señales dispersas a acciones coordinadas.</h2>
        </div>
        <div className="process-flow">
          <div className="process-step"><span>01</span><div><h3>Canales y procesos</h3><p>WhatsApp, formularios, procesos internos y bases de datos.</p></div></div>
          <ArrowRight aria-hidden="true" className="process-arrow" />
          <div className="process-step featured"><span>02</span><div><h3>HO Data</h3><p>Una capa operativa que conecta información y contexto.</p></div></div>
          <ArrowRight aria-hidden="true" className="process-arrow" />
          <div className="process-step"><span>03</span><div><h3>Automatización + datos</h3><p>Organización, seguimiento y reglas de negocio.</p></div></div>
          <ArrowRight aria-hidden="true" className="process-arrow" />
          <div className="process-step"><span>04</span><div><h3>Dashboards y acciones</h3><p>Indicadores claros para decidir y actuar.</p></div></div>
        </div>
      </section>

      <section className="security-section" id="seguridad">
        <div className="security-mark"><LockKeyhole aria-hidden="true" size={30} /><span>Acceso por organización</span></div>
        <div>
          <p className="site-kicker">Datos y privacidad</p>
          <h2>Separación y control desde el diseño.</h2>
          <p>Cada empresa trabaja con su propia información y configuración. Diseñamos la plataforma para mantener separados los datos de cada organización y aplicar controles de acceso según las necesidades del cliente.</p>
          <p>Esta sección se refiere a la información dentro de la plataforma. La protección de instalaciones físicas se describe en <Link href="#seguridad-electronica">seguridad electrónica</Link>.</p>
        </div>
      </section>

      <section className="site-section audience-section">
        <div className="site-section-heading">
          <p className="site-kicker">Para quién</p>
          <h2>Tecnología transversal para equipos que necesitan avanzar.</h2>
          <p>HO Data se adapta a empresas con procesos manuales, conversaciones fragmentadas o información dispersa.</p>
        </div>
        <div className="audience-grid">
          {audiences.map(([Icon, label]) => <div key={label}><Icon aria-hidden="true" size={19} /><span>{label}</span></div>)}
        </div>
      </section>

      <section className="final-cta" id="contacto">
        <Bot aria-hidden="true" size={30} />
        <h2>Convierta procesos manuales en información útil.</h2>
        <p>Descubra cómo HO Data puede ayudar a organizar, automatizar y analizar los procesos de su empresa.</p>
        <div className="site-actions">
          <WhatsAppLink topic="general" location="home-contacto">Escribir por WhatsApp</WhatsAppLink>
          <a className="site-button secondary light" href={`mailto:${contactEmails.sales}`}>Contactar por correo</a>
          <TrackedLink plain className="site-button secondary light" href={platformPath} event="platform_login_click" params={{ location: "home-contacto" }}>Ingresar a la plataforma</TrackedLink>
        </div>
      </section>
    </SiteShell>
  );
}
