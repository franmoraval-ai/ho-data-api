import { KeyRound } from "lucide-react";
import { Suspense } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { AuthCallbackClient } from "./callback-client";

export default function AuthCallbackPage() {
  return (
    <main className="login-page">
      <section className="login-brand-panel"><BrandLogo inverted /><div className="login-brand-copy"><p className="eyebrow">Acceso seguro</p><h1>Validando tu solicitud.</h1><p>Estamos preparando el cambio de contraseña.</p></div><div className="login-signals" aria-hidden="true"><KeyRound size={22} /></div></section>
      <section className="login-access-panel"><div className="login-access-content"><p className="eyebrow">Recuperación</p><h2>Verificando enlace</h2><Suspense fallback={<p className="form-success">Validando enlace...</p>}><AuthCallbackClient /></Suspense></div></section>
    </main>
  );
}