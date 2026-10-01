import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Eliminación de datos" };

export default async function DataDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  let completedAt: string | null = null;
  if (code && /^[a-f0-9]{32}$/.test(code)) {
    const admin = createAdminClient();
    const result = await admin
      .from("meta_data_deletion_requests")
      .select("completed_at")
      .eq("confirmation_code", code)
      .eq("status", "completed")
      .maybeSingle();
    completedAt = result.data?.completed_at ?? null;
  }

  return (
    <main className="legal-page">
      <header className="legal-header"><Link href="/" aria-label="Ir a HO Data"><BrandLogo /></Link><span>Privacidad y control</span></header>
      <article className="legal-document">
        <p className="eyebrow">Datos personales</p>
        <h1>Eliminación de datos</h1>
        {completedAt ? (
          <><h2>Solicitud completada</h2><p>La autorización de Meta y sus credenciales asociadas fueron eliminadas el {new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" }).format(new Date(completedAt))}.</p><p>Código de confirmación: <code>{code}</code></p></>
        ) : code ? (
          <><h2>Código no encontrado</h2><p>Verifica el código o escribe a <a href="mailto:francisco@hoseguridad.com">francisco@hoseguridad.com</a>.</p></>
        ) : (
          <><h2>Cómo solicitarla</h2><p>Elimina HO Data desde la configuración de aplicaciones y sitios web de Facebook para revocar la conexión automáticamente. También puedes solicitar acceso, corrección o eliminación escribiendo a <a href="mailto:francisco@hoseguridad.com">francisco@hoseguridad.com</a>.</p><p>Incluye el nombre de tu empresa y el correo asociado. Confirmaremos la solicitud y eliminaremos o anonimizaremos la información aplicable, salvo aquella que debamos conservar por obligación legal o seguridad.</p></>
        )}
      </article>
      <footer className="legal-footer"><Link href="/privacy">Privacidad</Link><Link href="/terms">Términos</Link></footer>
    </main>
  );
}