"use client";

import { Bot, Power, Save } from "lucide-react";
import { useActionState } from "react";

type ConfigurationState = {
  error?: string;
  success?: string;
};

type BotConfigurationAction = (
  previousState: ConfigurationState,
  formData: FormData
) => Promise<ConfigurationState>;

type Assistant = {
  id: string;
  name: string;
  area: string;
  systemPrompt: string;
  welcomeMessage: string | null;
  fallbackMessage: string | null;
  active: boolean;
};

type ConversationNumber = {
  id: string;
  label: string | null;
  phoneNumberId: string;
  assistantId: string | null;
};

type BotConfiguratorProps = {
  assistant: Assistant | null;
  companyId: string;
  numbers: ConversationNumber[];
  saveAction: BotConfigurationAction;
};

const initialState: ConfigurationState = {};

export function BotConfigurator({
  assistant,
  companyId,
  numbers,
  saveAction,
}: BotConfiguratorProps) {
  const [state, action, pending] = useActionState(
    saveAction,
    initialState
  );
  const assignedNumber = numbers.find(
    (number) => number.assistantId === assistant?.id
  );
  const activeNumberId = assistant?.active ? assignedNumber?.id : undefined;

  return (
    <section className="content-panel bot-configuration" id="bot-configuration">
      <div className="section-heading bot-section-heading">
        <div>
          <p className="eyebrow">Automatización</p>
          <h2>Asistente de WhatsApp</h2>
          <p>
            Configura qué responde el bot. Al apagarlo, los mensajes continúan
            guardándose sin enviar respuestas automáticas.
          </p>
        </div>
        <span className={assistant?.active ? "status-pill success" : "status-pill"}>
          <Power aria-hidden="true" size={13} />
          {assistant?.active ? "Bot encendido" : "Bot apagado"}
        </span>
      </div>

      {numbers.length ? (
        <form action={action} className="bot-configuration-form">
          <input name="company_id" type="hidden" value={companyId} />
          <input name="assistant_id" type="hidden" value={assistant?.id ?? ""} />

          <label>
            Estado
            <select defaultValue={assistant?.active ? "true" : "false"} name="active">
              <option value="true">Encendido</option>
              <option value="false">Apagado</option>
            </select>
          </label>

          <label>
            Número de WhatsApp
            <select
              defaultValue={assignedNumber?.id ?? numbers[0]?.id}
              name="whatsapp_number_id"
              required
            >
              {numbers.map((number) => (
                <option key={number.id} value={number.id}>
                  {number.label || number.phoneNumberId} —{" "}
                  {number.id === activeNumberId ? "Bot activo" : "Bot inactivo"}
                </option>
              ))}
            </select>
          </label>

          <div className="bot-number-status bot-field-full" aria-label="Estado del bot por número">
            <strong>
              {activeNumberId
                ? `Bot activo en ${assignedNumber?.label || assignedNumber?.phoneNumberId}`
                : "El bot no está activo en ningún número"}
            </strong>
            <ul>
              {numbers.map((number) => {
                const isActive = number.id === activeNumberId;
                return (
                  <li key={number.id}>
                    <span>{number.label || number.phoneNumberId}</span>
                    <span className={isActive ? "status-pill success" : "status-pill"}>
                      {isActive ? "Bot activo" : "Bot inactivo"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <label>
            Nombre del asistente
            <input
              defaultValue={assistant?.name ?? ""}
              maxLength={120}
              name="name"
              placeholder="Asistente comercial"
              required
            />
          </label>

          <label>
            Área o función
            <input
              defaultValue={assistant?.area ?? "general"}
              maxLength={120}
              name="area"
              placeholder="Ventas y servicio al cliente"
              required
            />
          </label>

          <label className="bot-field-full">
            Instrucciones del bot
            <textarea
              defaultValue={assistant?.systemPrompt ?? ""}
              maxLength={12000}
              minLength={20}
              name="system_prompt"
              placeholder="Describe la empresa, los servicios, el tono, las reglas y los límites del asistente."
              required
              rows={12}
            />
            <small>
              Estas instrucciones son la fuente principal sobre el negocio. No incluyas contraseñas, tokens ni datos sensibles.
            </small>
          </label>

          <label className="bot-field-full">
            Mensaje de bienvenida
            <textarea
              defaultValue={assistant?.welcomeMessage ?? ""}
              maxLength={2000}
              name="welcome_message"
              placeholder="Mensaje para la primera respuesta de una conversación."
              rows={4}
            />
          </label>

          <label className="bot-field-full">
            Mensaje de respaldo
            <textarea
              defaultValue={assistant?.fallbackMessage ?? ""}
              maxLength={2000}
              name="fallback_message"
              placeholder="Mensaje utilizado cuando no sea posible generar una respuesta."
              rows={4}
            />
          </label>

          <div className="bot-form-actions bot-field-full">
            <span>
              <Bot aria-hidden="true" size={17} />
              {assistant ? "Configuración existente" : "Nuevo asistente"}
            </span>
            <button className="save-button" disabled={pending} type="submit">
              <Save aria-hidden="true" size={17} />
              {pending ? "Guardando..." : "Guardar configuración"}
            </button>
          </div>
          <StateMessage state={state} />
        </form>
      ) : (
        <p className="empty-state">
          Conecta o registra primero un número de WhatsApp para conversaciones.
        </p>
      )}
    </section>
  );
}

function StateMessage({ state }: { state: ConfigurationState }) {
  if (!state.error && !state.success) return null;
  return (
    <p aria-live="polite" className={state.error ? "form-message error bot-field-full" : "form-message bot-field-full"}>
      {state.error ?? state.success}
    </p>
  );
}
