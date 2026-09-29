import { KeyRound } from "lucide-react";

import { BrandLogo } from "@/components/brand-logo";
import { RecoveryForm } from "./recovery-form";

export default function ForgotPasswordPage() {
  return (
    <main className="login-page">
      <section className="login-brand-panel"><BrandLogo inverted /><div className="login-brand-copy"><p className="eyebrow">Acceso seguro</p><h1>Recupera el control de tu cuenta.</h1><p>Recibirás un enlace de uso único para definir una contraseña nueva.</p></div><div className="login-signals" aria-hidden="true"><KeyRound size={22} /></div></section>
      <section className="login-access-panel"><div className="login-access-content"><p className="eyebrow">Recuperación</p><h2>Cambiar contraseña</h2><p className="login-subtitle">Escribe el correo asociado a tu cuenta.</p><RecoveryForm /></div></section>
    </main>
  );
}