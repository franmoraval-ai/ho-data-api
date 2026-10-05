import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = {
  title: "Términos del servicio",
  description: "Condiciones generales para el uso de los servicios tecnológicos de HO Data.",
  alternates: { canonical: "/terminos" },
};

export default function PublicTermsPage() {
  return (
    <main className="site-legal-page">
      <header><Link href="/" aria-label="Ir a HO Data"><BrandLogo /></Link><Link href="/privacidad">Privacidad</Link></header>
      <article>
        <p className="site-kicker">Condiciones</p>
        <h1>Términos del servicio</h1>
        <p><strong>Vigentes desde el 3 de octubre de 2026.</strong></p>
        <p className="legal-notice">Estos términos regulan el uso de HO Data, un servicio de <strong>Los Halcones del Oriente Seguridad Internacional Sociedad Anónima</strong>, cédula jurídica 3-101-633301. Domicilio: San José, Santa Ana, Brasil, barrio Copey, del peaje hacia Ciudad Colón 1 km, a mano derecha, oficinas principales de Halcones del Oriente.</p>

        <h2>1. Descripción del servicio</h2>
        <p>HO Data proporciona herramientas de automatización, organización de información, analítica, inteligencia artificial e integración con canales empresariales. Las funciones disponibles dependen de la configuración y del servicio acordado.</p>

        <h2>2. Responsabilidades del cliente</h2>
        <p>El cliente es responsable de la información que incorpora, de autorizar a sus usuarios, de mantener datos correctos y de contar con las bases o permisos necesarios para tratar información y comunicarse con terceros.</p>

        <h2>3. Uso aceptable</h2>
        <p>La plataforma no debe utilizarse para actividades ilícitas, fraude, abuso, acceso no autorizado, distribución de contenido dañino o comunicaciones contrarias a la normativa y a las políticas de los canales conectados.</p>

        <h2>4. Cuentas y accesos</h2>
        <p>Cada usuario debe proteger sus credenciales y utilizar los permisos asignados. La organización cliente debe informar oportunamente cambios de personal, accesos indebidos o incidentes relacionados con sus cuentas.</p>

        <h2>5. Disponibilidad e integraciones</h2>
        <p>El servicio puede depender de proveedores externos y requerir mantenimiento o actualizaciones. Cambios o interrupciones en servicios de terceros pueden afectar temporalmente determinadas funciones.</p>

        <h2>6. Propiedad intelectual</h2>
        <p>La plataforma, su software, diseño y documentación pertenecen a sus respectivos titulares. El cliente conserva los derechos y responsabilidades que correspondan sobre su información y contenido.</p>

        <h2>7. Limitaciones</h2>
        <p>Las automatizaciones, análisis e indicadores apoyan la operación, pero no sustituyen el criterio profesional ni garantizan resultados específicos. Las limitaciones contractuales aplicables deben quedar definidas en el acuerdo correspondiente.</p>

        <h2>8. Terminación</h2>
        <p>El acceso puede terminar por solicitud, vencimiento, incumplimiento, riesgo de seguridad o las demás causas acordadas. La gestión posterior de datos y accesos dependerá de las obligaciones aplicables y del contrato.</p>

        <h2>9. Ley aplicable y jurisdicción</h2>
        <p>Estos términos se rigen por las leyes de la República de Costa Rica. Las controversias relacionadas con el servicio serán atendidas ante los tribunales competentes de Costa Rica, salvo que una norma de cumplimiento obligatorio disponga otra cosa.</p>

        <h2>10. Contacto</h2>
        <p>Para consultas legales, de privacidad o administrativas relacionadas con el servicio, escriba a <a href="mailto:admin@hodatalab.com">admin@hodatalab.com</a>.</p>
      </article>
      <footer><Link href="/">Volver al inicio</Link><Link href="/privacidad">Política de privacidad</Link></footer>
    </main>
  );
}