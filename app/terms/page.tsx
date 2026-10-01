import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = { title: "Términos del servicio" };

export default function TermsPage() {
  return (
    <main className="legal-page">
      <header className="legal-header">
        <Link href="/" aria-label="Ir a HO Data"><BrandLogo /></Link>
        <span>Vigentes desde el 30 de septiembre de 2026</span>
      </header>
      <article className="legal-document">
        <p className="eyebrow">Condiciones</p>
        <h1>Términos del servicio</h1>
        <p>Estos términos regulan el uso de HO Data, un servicio de Los Halcones del Oriente Seguridad Internacional Sociedad Anónima, cédula jurídica 3-101-633301.</p>

        <h2>1. Servicio</h2>
        <p>HO Data proporciona herramientas de gestión, análisis, automatización e integración con canales empresariales. Las funciones disponibles dependen del plan y la configuración de cada cliente.</p>

        <h2>2. Uso autorizado</h2>
        <p>El cliente debe proteger sus accesos, mantener información correcta y utilizar el servicio conforme a la ley, las políticas de Meta y WhatsApp y los derechos de terceros. No podrá usar HO Data para fraude, abuso, mensajes no solicitados o contenido ilícito.</p>

        <h2>3. Datos y comunicaciones</h2>
        <p>El cliente conserva responsabilidad sobre sus contactos, contenidos y bases legales para comunicarse. Autoriza a HO Data y sus proveedores a tratar la información necesaria para ejecutar el servicio según la <Link href="/privacy">Política de privacidad</Link>.</p>

        <h2>4. Integraciones</h2>
        <p>Las integraciones dependen de plataformas externas. El cliente debe conservar permisos válidos y cumplir sus términos. Cambios, suspensiones o límites aplicados por terceros pueden afectar temporalmente las funciones.</p>

        <h2>5. Disponibilidad y responsabilidad</h2>
        <p>Aplicamos medidas razonables de continuidad y seguridad, sin garantizar operación ininterrumpida. En la medida permitida por la ley, no respondemos por fallos de terceros, uso no autorizado de credenciales o decisiones tomadas exclusivamente a partir de automatizaciones.</p>

        <h2>6. Suspensión y terminación</h2>
        <p>Podemos suspender accesos por riesgo de seguridad, incumplimiento o requerimiento legal. Al terminar la relación se revocarán las integraciones y se gestionarán los datos conforme a los plazos aplicables.</p>

        <h2>7. Contacto</h2>
        <p>Consultas legales o del servicio: <a href="mailto:francisco@hoseguridad.com">francisco@hoseguridad.com</a>.</p>
      </article>
      <footer className="legal-footer"><Link href="/privacy">Privacidad</Link><Link href="/data-deletion">Eliminación de datos</Link></footer>
    </main>
  );
}