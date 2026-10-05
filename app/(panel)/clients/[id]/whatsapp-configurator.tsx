"use client";

import { Cable, Copy, KeyRound, Power, Save } from "lucide-react";
import { useActionState, useState } from "react";

import {
  rotateWhatsAppIntegrationKey,
  saveWhatsAppNumber,
  setWhatsAppIntegrationActive,
  type WhatsAppIntegrationState,
} from "./actions";

type WhatsAppNumber = {
  id: string;
  phoneNumberId: string;
  wabaId: string | null;
  label: string | null;
  active: boolean;
  mode: "commercial" | "notifications";
  integration: {
    active: boolean;
    keyHint: string;
    rotatedAt: string;
  } | null;
};

type WhatsAppConfiguratorProps = {
  companyId: string;
  connectionStatus?: string;
  embeddedSignupEnabled: boolean;
  numbers: WhatsAppNumber[];
};

const initialState: WhatsAppIntegrationState = {};

export function WhatsAppConfigurator({
  companyId,
  connectionStatus,
  embeddedSignupEnabled,
  numbers,
}: WhatsAppConfiguratorProps) {
  const [state, action, pending] = useActionState(saveWhatsAppNumber, initialState);
  const connectionMessages: Record<string, WhatsAppIntegrationState> = {
    connected: { success: "Cuenta de WhatsApp conectada." },
    cancelled: { error: "La conexión con Meta fue cancelada." },
    "oauth-error": { error: "Meta rechazó el inicio de sesión. Revisa la configuración OAuth." },
    "no-assets": { error: "Meta no devolvió cuentas de WhatsApp autorizadas." },
    error: { error: "No fue posible completar la conexión con Meta." },
  };

  return (
    <section className="content-panel whatsapp-configuration" id="whatsapp-configuration">
      <div className="section-heading whatsapp-section-heading">
        <div>
          <p className="eyebrow">Canal operativo</p>
          <h2>WhatsApp Business</h2>
        </div>
        {embeddedSignupEnabled ? (
          <a
            className="save-button"
            href={`/api/meta/embedded-signup/start?company_id=${encodeURIComponent(companyId)}`}
          >
            <Cable aria-hidden="true" size={17} />
            Conectar cuenta Meta
          </a>
        ) : null}
      </div>
      {connectionStatus && connectionMessages[connectionStatus]
        ? <StateMessage state={connectionMessages[connectionStatus]} />
        : null}

      <form action={action} className="whatsapp-number-form">
        <input name="company_id" type="hidden" value={companyId} />
        <label>
          Nombre
          <input maxLength={120} name="label" placeholder="Alertas operativas" />
        </label>
        <label>
          WABA ID
          <input inputMode="numeric" name="waba_id" placeholder="ID de cuenta de Meta" />
        </label>
        <label>
          Phone Number ID
          <input inputMode="numeric" name="phone_number_id" placeholder="ID del número en Meta" required />
        </label>
        <label>
          Uso del canal
          <select defaultValue="commercial" name="mode">
            <option value="commercial">Conversaciones y respuestas</option>
            <option value="notifications">Avisos operativos</option>
          </select>
        </label>
        <button className="save-button" disabled={pending} type="submit">
          <Save aria-hidden="true" size={17} />
          {pending ? "Guardando..." : "Registrar número"}
        </button>
      </form>
      <StateMessage state={state} />

      <div className="whatsapp-number-list">
        {numbers.length ? numbers.map((number) => (
          <article className="whatsapp-number-row" key={number.id}>
            <div>
              <strong>{number.label || "Número sin nombre"}</strong>
              <small>Phone ID {number.phoneNumberId}{number.wabaId ? ` · WABA ${number.wabaId}` : ""}</small>
            </div>
            {number.mode === "notifications" ? (
              <CredentialControls companyId={companyId} number={number} />
            ) : (
              <span className="status-pill success">Conversaciones</span>
            )}
          </article>
        )) : <p className="empty-state">No hay números de WhatsApp configurados.</p>}
      </div>
    </section>
  );
}

function CredentialControls({ companyId, number }: { companyId: string; number: WhatsAppNumber }) {
  const [rotateState, rotateAction, rotating] = useActionState(
    rotateWhatsAppIntegrationKey,
    initialState
  );
  const [activeState, activeAction, changing] = useActionState(
    setWhatsAppIntegrationActive,
    initialState
  );
  const [copied, setCopied] = useState(false);

  async function copyApiKey() {
    if (!rotateState.apiKey) return;
    await navigator.clipboard.writeText(rotateState.apiKey);
    setCopied(true);
  }

  return (
    <div className="whatsapp-credential-controls">
      <span className={number.integration?.active ? "status-pill success" : "status-pill"}>
        {number.integration?.active
          ? `Activa ····${number.integration.keyHint}`
          : number.integration ? "Revocada" : "Sin credencial"}
      </span>
      <div className="whatsapp-credential-actions">
        <form action={rotateAction}>
          <input name="company_id" type="hidden" value={companyId} />
          <input name="whatsapp_number_id" type="hidden" value={number.id} />
          <button className="secondary-button" disabled={rotating} type="submit">
            <KeyRound aria-hidden="true" size={16} />
            {number.integration ? "Rotar" : "Generar clave"}
          </button>
        </form>
        {number.integration ? (
          <form action={activeAction}>
            <input name="company_id" type="hidden" value={companyId} />
            <input name="whatsapp_number_id" type="hidden" value={number.id} />
            <input name="active" type="hidden" value={number.integration.active ? "false" : "true"} />
            <button className="icon-button" disabled={changing} title={number.integration.active ? "Revocar credencial" : "Activar credencial"} type="submit">
              <Power aria-hidden="true" size={17} />
            </button>
          </form>
        ) : null}
      </div>
      {rotateState.apiKey ? (
        <div className="generated-api-key">
          <code>{rotateState.apiKey}</code>
          <button className="icon-button" onClick={copyApiKey} title="Copiar clave" type="button">
            <Copy aria-hidden="true" size={16} />
          </button>
          <small>{copied ? "Copiada" : "Disponible solo en esta respuesta"}</small>
        </div>
      ) : null}
      <StateMessage state={rotateState.error ? rotateState : activeState.error ? activeState : rotateState.success ? rotateState : activeState} />
    </div>
  );
}

function StateMessage({ state }: { state: WhatsAppIntegrationState }) {
  if (!state.error && !state.success) return null;
  return (
    <p className={state.error ? "form-message error" : "form-message"}>
      {state.error ?? state.success}
    </p>
  );
}
