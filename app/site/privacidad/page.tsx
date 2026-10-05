import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Información general sobre el tratamiento de datos en los servicios de HO Data.",
  alternates: { canonical: "/privacidad" },
};

export default function PublicPrivacyPage() {
  return (
    <main className="site-legal-page">
      <header><Link href="/" aria-label="Ir a HO Data"><BrandLogo /></Link><Link href="/terminos">Términos</Link></header>
      <article>
        <p className="site-kicker">Privacidad</p>
        <h1>Política de privacidad</h1>
        <p><strong>Vigente desde el 3 de octubre de 2026.</strong></p>
        <p className="legal-notice"><strong>Los Halcones del Oriente Seguridad Internacional Sociedad Anónima</strong>, cédula jurídica 3-101-633301, es responsable de HO Data. Domicilio: San José, Santa Ana, Brasil, barrio Copey, del peaje hacia Ciudad Colón 1 km, a mano derecha, oficinas principales de Halcones del Oriente.</p>

        <h2>1. Información recopilada</h2>
        <p>Según los servicios utilizados, podemos tratar datos de cuenta, información de empresa, usuarios, permisos, contactos, solicitudes, archivos, configuraciones y registros técnicos necesarios para operar la plataforma.</p>

        <h2>2. Finalidad del tratamiento</h2>
        <p>La información se utiliza para prestar, configurar y mantener los servicios; gestionar accesos; automatizar procesos autorizados; mostrar indicadores; brindar soporte; investigar incidencias y proteger la operación.</p>

        <h2>3. Comunicaciones empresariales</h2>
        <p>Cuando un cliente conecta canales empresariales, HO Data puede procesar contactos, conversaciones, mensajes, archivos y estados de entrega siguiendo la configuración y las instrucciones de esa organización.</p>

        <h2>4. Servicios y proveedores tecnológicos</h2>
        <p>Para operar la plataforma pueden intervenir proveedores de infraestructura, bases de datos, mensajería, correo, analítica e inteligencia artificial. El alcance depende de las funciones contratadas y configuradas por cada cliente.</p>

        <h2>5. Seguridad</h2>
        <p>Se aplican controles técnicos y organizativos orientados a restringir el acceso, separar la información de cada organización y mantener trazabilidad operativa. Ningún sistema puede garantizar riesgo cero.</p>

        <h2>6. Conservación</h2>
        <p>La información se conserva durante el tiempo necesario para prestar el servicio, atender solicitudes, mantener registros operativos y cumplir las obligaciones aplicables. Los plazos concretos deben definirse según el servicio y la relación contractual.</p>

        <h2>7. Derechos del usuario</h2>
        <p>Las personas pueden solicitar información, actualización, corrección o eliminación de sus datos cuando corresponda. Las solicitudes relacionadas con datos administrados por una empresa cliente pueden requerir coordinación con esa organización.</p>

        <h2>8. Legislación aplicable</h2>
        <p>El tratamiento de información descrito en esta política se rige por la legislación aplicable de la República de Costa Rica, sin perjuicio de otras normas de cumplimiento obligatorio que puedan corresponder.</p>

        <h2>9. Contacto</h2>
        <p>Para consultas o solicitudes relacionadas con privacidad y ejercicio de derechos, escriba a <a href="mailto:admin@hodatalab.com">admin@hodatalab.com</a>.</p>
      </article>
      <footer><Link href="/">Volver al inicio</Link><Link href="/terminos">Términos del servicio</Link></footer>
    </main>
  );
}