import { BarChart3, Bot, MessageSquareText } from "lucide-react";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/brand-logo";
import { getCurrentMembership } from "@/lib/auth";

import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; reset?: string }>;
}) {
  const membership = await getCurrentMembership();
  const { invite, reset } = await searchParams;

  if (membership) {
    redirect("/dashboard");
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <BrandLogo inverted />

        <div className="login-brand-copy">
          <p className="eyebrow">Inteligencia operativa</p>
          <h1>Conversaciones que se convierten en decisiones.</h1>
          <p>
            Un solo espacio para seguir oportunidades, atención y señales de
            negocio en tiempo real.
          </p>
        </div>

        <div className="login-signals" aria-hidden="true">
          <MessageSquareText size={22} />
          <Bot size={22} />
          <BarChart3 size={22} />
        </div>

        <div className="brand-data-visual" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </section>

      <section className="login-access-panel">
        <div className="login-access-content">
          <p className="eyebrow">Panel empresarial</p>
          <h2>Bienvenido de nuevo</h2>
          <p className="login-subtitle">Accede a tu espacio de trabajo.</p>
          {invite === "success" ? <p className="form-success">Cuenta configurada. Ya puedes iniciar sesión.</p> : reset === "success" ? <p className="form-success">Contraseña actualizada. Ya puedes iniciar sesión.</p> : null}
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
