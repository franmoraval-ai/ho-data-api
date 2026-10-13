import { KeyRound } from "lucide-react";
import { Suspense } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { PasswordForm } from "./password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ flow?: string }>;
}) {
  const { flow } = await searchParams;
  const isInvitation = flow === "invite";

  return (
    <main className="login-page">
      <section className="login-brand-panel"><BrandLogo inverted /><div className="login-brand-copy"><p className="eyebrow">Acceso seguro</p><h1>{isInvitation ? "Crea tu contraseña." : "Define una nueva contraseña."}</h1><p>{isInvitation ? "Tu invitación fue validada. Configura la contraseña de tu cuenta para continuar." : "El enlace de recuperación ya fue validado para esta sesión."}</p></div><div className="login-signals" aria-hidden="true"><KeyRound size={22} /></div></section>
      <section className="login-access-panel"><div className="login-access-content"><p className="eyebrow">{isInvitation ? "Cuenta nueva" : "Nueva credencial"}</p><h2>{isInvitation ? "Completar invitación" : "Actualizar contraseña"}</h2><p className="login-subtitle">Usa al menos ocho caracteres.</p><Suspense fallback={<p className="form-success">Validando enlace...</p>}><PasswordForm /></Suspense></div></section>
    </main>
  );
}
