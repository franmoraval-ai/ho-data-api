import { KeyRound } from "lucide-react";
import { Suspense } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { PasswordForm } from "./password-form";

export default function ResetPasswordPage() {
  return (
    <main className="login-page">
      <section className="login-brand-panel"><BrandLogo inverted /><div className="login-brand-copy"><p className="eyebrow">Acceso seguro</p><h1>Define una nueva contraseña.</h1><p>El enlace de recuperación ya fue validado para esta sesión.</p></div><div className="login-signals" aria-hidden="true"><KeyRound size={22} /></div></section>
      <section className="login-access-panel"><div className="login-access-content"><p className="eyebrow">Nueva credencial</p><h2>Actualizar contraseña</h2><p className="login-subtitle">Usa al menos ocho caracteres.</p><Suspense fallback={<p className="form-success">Validando enlace...</p>}><PasswordForm /></Suspense></div></section>
    </main>
  );
}