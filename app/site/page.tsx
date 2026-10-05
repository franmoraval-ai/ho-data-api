import {
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  BriefcaseBusiness,
  Check,
  Database,
  FileInput,
  FormInput,
  Headphones,
  LockKeyhole,
  MessageCircleMore,
  Network,
  Settings2,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

const platformPath = "/login";
const whatsappUrl = "https://wa.me/50686060379?text=Hola%2C%20me%20gustar%C3%ADa%20conocer%20m%C3%A1s%20sobre%20HO%20Data";

const solutions = [
  {
    icon: Settings2,
    number: "01",
    title: "Automatización",
    copy: "Reducimos tareas repetitivas y conectamos procesos para que su equipo pueda enfocarse en lo que realmente requiere atención.",
  },
  {
    icon: BarChart3,
    number: "02",
    title: "Analítica de datos",
    copy: "Organizamos información dispersa y la transformamos en indicadores y dashboards útiles para la toma de decisiones.",
  },
  {
    icon: Sparkles,
    number: "03",
    title: "Inteligencia artificial",
    copy: "Incorporamos herramientas de IA en procesos empresariales donde puedan generar valor real, manteniendo control y trazabilidad.",
  },
];

const whatsappBenefits = [
  "Centralización de conversaciones",
  "Automatización de tareas repetitivas",
  "Seguimiento de solicitudes y contactos",
  "Organización de información",
  "Métricas de comunicación",
  "Integración con procesos empresariales",
  "Trazabilidad",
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
    <main className="public-site">
      <nav className="site-nav" aria-label="Navegación principal">
        <Link href="#inicio" aria-label="HO Data, inicio"><BrandLogo /></Link>
        <div className="site-nav-links">
          <Link href="#soluciones">Soluciones</Link>
          <Link href="#whatsapp">WhatsApp empresarial</Link>
          <Link href="#seguridad">Datos y seguridad</Link>
        </div>
        <a className="site-nav-access" href={platformPath}>Ingresar<ArrowRight aria-hidden="true" size={15} /></a>
      </nav>

      <section className="site-hero" id="inicio">
        <div className="site-hero-copy">
          <p className="site-kicker">Automatización · analítica · inteligencia artificial</p>
          <h1>Datos que impulsan decisiones.</h1>
          <p>Automatice procesos, centralice conversaciones y convierta la información de su empresa en decisiones accionables.</p>
          <div className="site-actions">
            <Link className="site-button primary" href="#soluciones">Conocer soluciones<ArrowRight aria-hidden="true" size={17} /></Link>
            <a className="site-button secondary" href={platformPath}>Ingresar a la plataforma</a>
          </div>
        </div>
        <div className="site-system-visual" aria-label="Flujo de información empresarial hacia indicadores y acciones">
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
          <h2>Convertimos operación en claridad.</h2>
          <p>Diseñamos tecnología alrededor de los procesos reales de cada empresa.</p>
        </div>
        <div className="solutions-grid">
          {solutions.map(({ icon: Icon, number, title, copy }) => (
            <article className="solution-item" key={title}>
              <div><span>{number}</span><Icon aria-hidden="true" size={23} /></div>
              <h3>{title}</h3>
              <p>{copy}</p>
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
          <p className="site-kicker">Datos y seguridad</p>
          <h2>Separación y control desde el diseño.</h2>
          <p>Cada empresa trabaja con su propia información y configuración. Diseñamos la plataforma para mantener separados los datos de cada organización y aplicar controles de acceso según las necesidades del cliente.</p>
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
          <a className="site-button primary" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircleMore aria-hidden="true" size={17} />Escribir por WhatsApp</a>
          <a className="site-button secondary light" href="mailto:ventas@hodatalab.com">Contactar por correo</a>
          <a className="site-button secondary light" href={platformPath}>Ingresar a la plataforma</a>
        </div>
      </section>

      <footer className="site-footer">
        <div><BrandLogo inverted /><p>Datos que impulsan decisiones.</p></div>
        <div>
          <Link href="#soluciones">Soluciones</Link>
          <Link href="#whatsapp">WhatsApp empresarial</Link>
          <Link href="/privacidad">Privacidad</Link>
          <Link href="/terminos">Términos</Link>
          <a href={whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>
          <a href="mailto:info@hodatalab.com">Información</a>
          <a href="mailto:soporte@hodatalab.com">Soporte</a>
          <a href={platformPath}>Ingresar a la plataforma</a>
        </div>
        <span>© {new Date().getFullYear()} HO Data</span>
      </footer>
    </main>
  );
}