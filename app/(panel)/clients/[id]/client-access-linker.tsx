"use client";

import { UserRoundCog } from "lucide-react";
import { useActionState } from "react";

import {
  enableOperatorClientAccess,
  type ConfigurationState,
} from "./actions";

const initialState: ConfigurationState = {};

export function ClientAccessLinker({ companyId }: { companyId: string }) {
  const [state, action, pending] = useActionState(
    enableOperatorClientAccess,
    initialState
  );

  return (
    <section className="content-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Onboarding del cliente</p>
          <h2>Acceso operativo</h2>
        </div>
        <UserRoundCog aria-hidden="true" size={22} />
      </div>
      <p className="settings-assistant-intro">
        Si acabas de crear esta empresa y aún no puedes entrar como su usuario,
        habilita primero tu acceso a este cliente. Después podrás cambiarte de
        empresa desde el selector y enviar invitaciones desde Usuarios.
      </p>
      <form action={action} className="inline-action-form">
        <input name="company_id" type="hidden" value={companyId} />
        <button className="save-button" disabled={pending} type="submit">
          {pending ? "Habilitando..." : "Habilitar mi acceso a esta empresa"}
        </button>
      </form>
      {state.error || state.success ? (
        <p className={state.error ? "form-message error" : "form-message"}>
          {state.error ?? state.success}
        </p>
      ) : null}
    </section>
  );
}
