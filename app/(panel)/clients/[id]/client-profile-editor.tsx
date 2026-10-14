"use client";

import { Save } from "lucide-react";
import { useActionState } from "react";

import { saveClientProfile, type ClientProfileState } from "./actions";

const initialState: ClientProfileState = {};

type ClientProfileEditorProps = {
  client: {
    id: string;
    name: string;
    primaryContactName: string | null;
    primaryContactEmail: string | null;
    primaryContactPhone: string | null;
    startedAt: string | null;
    nextRenewalAt: string | null;
    notes: string | null;
  };
};

export function ClientProfileEditor({ client }: ClientProfileEditorProps) {
  const [state, action, pending] = useActionState(saveClientProfile, initialState);

  return (
    <section className="content-panel client-profile-editor">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Información editable</p>
          <h2>Datos del cliente</h2>
        </div>
      </div>
      <form action={action}>
        <input name="company_id" type="hidden" value={client.id} />
        <div className="client-profile-fields">
          <label>
            Nombre del cliente
            <input defaultValue={client.name} maxLength={160} name="name" required />
          </label>
          <label>
            Contacto principal
            <input defaultValue={client.primaryContactName ?? ""} maxLength={160} name="primary_contact_name" />
          </label>
          <label>
            Correo electrónico
            <input defaultValue={client.primaryContactEmail ?? ""} maxLength={254} name="primary_contact_email" type="email" />
          </label>
          <label>
            Teléfono
            <input defaultValue={client.primaryContactPhone ?? ""} maxLength={40} name="primary_contact_phone" type="tel" />
          </label>
          <label>
            Inicio del servicio
            <input defaultValue={client.startedAt ?? ""} name="started_at" type="date" />
          </label>
          <label>
            Próxima renovación
            <input defaultValue={client.nextRenewalAt ?? ""} name="next_renewal_at" type="date" />
          </label>
          <label className="client-profile-notes">
            Notas e incidencias
            <textarea defaultValue={client.notes ?? ""} maxLength={4000} name="notes" rows={4} />
          </label>
        </div>
        <div className="configuration-footer">
          <span aria-live="polite" className={state.error ? "form-message error" : "form-message"}>
            {state.error ?? state.success}
          </span>
          <button className="save-button" disabled={pending} type="submit">
            <Save aria-hidden="true" size={16} />
            {pending ? "Guardando..." : "Guardar datos"}
          </button>
        </div>
      </form>
    </section>
  );
}