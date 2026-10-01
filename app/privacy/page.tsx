import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <header className="legal-header">
        <Link href="/" aria-label="Ir a HO Data"><BrandLogo /></Link>
        <span>Vigente desde el 30 de septiembre de 2026</span>
      </header>
      <article className="legal-document">
        <p className="eyebrow">Privacidad</p>
        <h1>Política de privacidad</h1>
        <p>Esta política explica cómo HO Data trata información al prestar sus servicios de gestión comercial, automatización y mensajería empresarial.</p>

        <h2>1. Responsable</h2>
        <p><strong>Los Halcones del Oriente Seguridad Internacional Sociedad Anónima</strong>, cédula jurídica 3-101-633301, es responsable de HO Data y Hodatalab. Para consultas o ejercicio de derechos: <a href="mailto:francisco@hoseguridad.com">francisco@hoseguridad.com</a>.</p>

        <h2>2. Información tratada</h2>
        <ul>
          <li>Datos de cuenta, identidad, empresa, usuarios y permisos.</li>
          <li>Identificadores de Meta, cuentas de WhatsApp Business, números y autorizaciones.</li>
          <li>Contactos, teléfonos, conversaciones, mensajes y archivos gestionados por cada cliente.</li>
          <li>Estados de entrega, eventos técnicos, registros de seguridad y auditoría.</li>
          <li>Información comercial, oportunidades, solicitudes y configuraciones operativas.</li>
        </ul>

        <h2>3. Finalidades</h2>
        <p>Usamos la información para prestar y proteger el servicio, conectar canales autorizados, enviar y recibir mensajes, mostrar métricas, automatizar flujos, brindar soporte, prevenir abuso y cumplir obligaciones legales. No vendemos datos personales.</p>

        <h2>4. Base y control del cliente</h2>
        <p>Tratamos datos para ejecutar el servicio contratado, atender solicitudes autorizadas y cumplir obligaciones. Cada empresa cliente controla los datos que incorpora y debe contar con las autorizaciones necesarias para comunicarse con sus contactos.</p>

        <h2>5. Proveedores y transferencias</h2>
        <p>Podemos utilizar proveedores necesarios para operar HO Data, incluidos Meta y WhatsApp, infraestructura de alojamiento, base de datos, correo y servicios de inteligencia artificial. Limitamos el acceso a la finalidad contratada y aplicamos medidas razonables de protección.</p>

        <h2>6. Conservación y seguridad</h2>
        <p>Conservamos la información mientras la cuenta esté activa y durante los plazos necesarios para seguridad, respaldo, auditoría o cumplimiento legal. Los tokens de integración se almacenan cifrados y los accesos se restringen por empresa y rol.</p>

        <h2>7. Derechos y eliminación</h2>
        <p>Las personas pueden solicitar acceso, corrección, oposición, revocación o eliminación escribiendo al correo indicado. Las conexiones de Meta también pueden eliminarse mediante nuestra <Link href="/data-deletion">página de eliminación de datos</Link>.</p>

        <h2>8. Cambios</h2>
        <p>Podemos actualizar esta política por cambios legales o funcionales. Publicaremos aquí la versión vigente y su fecha.</p>
      </article>
      <footer className="legal-footer"><Link href="/terms">Términos del servicio</Link><Link href="/data-deletion">Eliminación de datos</Link></footer>
    </main>
  );
}