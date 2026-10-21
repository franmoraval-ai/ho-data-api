"use client";

import { Bot, Power, Save } from "lucide-react";
import { useActionState, useState } from "react";

type ConfigurationState = { error?: string; success?: string };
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
  assistants: Assistant[];
  companyId: string;
  numbers: ConversationNumber[];
  saveAction: BotConfigurationAction;
};

const initialState: ConfigurationState = {};
const newBotId = "__new__";

export function BotConfigurator({
  assistants,
  companyId,
  numbers,
  saveAction,
}: BotConfiguratorProps) {
  const defaultId = numbers.find((number) => Boolean(number.assistantId))?.assistantId
    || assistants[0]?.id
    || newBotId;
  const [selectedId, setSelectedId] = useState(defaultId);
  const [state, action, pending] = useActionState(saveAction, initialState);
  const assistant = assistants.find((candidate) => candidate.id === selectedId) ?? null;
  const assignedNumbers = numbers.filter((number) => number.assistantId === assistant?.id);
  const assistantById = new Map(assistants.map((candidate) => [candidate.id, candidate]));

  return (
    <section className="content-panel bot-configuration" id="bot-configuration">
      <div className="section-heading bot-section-heading">
        <div>
          <p className="eyebrow">Automatización por número</p>
          <h2>Asistentes de WhatsApp</h2>
          <p>
            Cada bot conserva sus propias instrucciones. Puedes asignarlo a uno
            o varios números; cada número responde únicamente con el bot que tenga asignado.
          </p>
        </div>
        <span className={assistant?.active && assignedNumbers.length ? "status-pill success" : "status-pill"}>
          <Power aria-hidden="true" size={13} />
          {assistant?.active && assignedNumbers.length
            ? `Activo en ${assignedNumbers.length} ${assignedNumbers.length === 1 ? "número" : "números"}`
            : "Bot apagado"}
        </span>
      </div>

      {numbers.length ? (
        <>
          <label className="bot-assistant-picker">
            Bot que deseas configurar
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {assistants.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name} — {candidate.active ? "Encendido" : "Apagado"}
                </option>
              ))}
              <option value={newBotId}>+ Crear un bot nuevo</option>
            </select>
          </label>

          <form action={action} className="bot-configuration-form" key={selectedId}>
            <input name="company_id" type="hidden" value={companyId} />
            <input name="assistant_id" type="hidden" value={assistant?.id ?? ""} />

            <label>
              Estado de este bot
              <select defaultValue={assistant?.active ? "true" : "false"} name="active">
                <option value="true">Encendido</option>
                <option value="false">Apagado</option>
              </select>
            </label>

            <fieldset className="bot-number-selector bot-field-full">
              <legend>Números donde funcionará este bot</legend>
              <p>Selecciona uno o varios. Si un número tenía otro bot, será reasignado a este al guardar.</p>
              {numbers.map((number) => {
                const assignedBot = number.assistantId ? assistantById.get(number.assistantId) : null;
                return (
                  <label key={number.id}>
                    <input
                      defaultChecked={number.assistantId === assistant?.id}
                      name="whatsapp_number_ids"
                      type="checkbox"
                      value={number.id}
                    />
                    <span>
                      <strong>{number.label || number.phoneNumberId}</strong>
                      <small>
                        {number.assistantId === assistant?.id
                          ? "Este bot está activo aquí"
                          : assignedBot
                            ? `Actualmente usa: ${assignedBot.name}`
                            : "Sin bot asignado"}
                      </small>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="bot-number-status bot-field-full" aria-label="Estado del bot por número">
              <strong>Resumen de todos los números</strong>
              <ul>
                {numbers.map((number) => {
                  const assignedBot = number.assistantId ? assistantById.get(number.assistantId) : null;
                  const isActive = Boolean(assignedBot?.active);
                  return (
                    <li key={number.id}>
                      <span>{number.label || number.phoneNumberId}</span>
                      <span className={isActive ? "status-pill success" : "status-pill"}>
                        {isActive ? assignedBot?.name : "Bot inactivo"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <label>
              Nombre del asistente
              <input defaultValue={assistant?.name ?? ""} maxLength={120} name="name" placeholder="Ej. Bot de Reclutamiento" required />
            </label>

            <label>
              Área o función
              <input defaultValue={assistant?.area ?? "general"} maxLength={120} name="area" placeholder="Ventas, reclutamiento o servicio" required />
            </label>

            <label className="bot-field-full">
              Instrucciones del bot
              <textarea
                defaultValue={assistant?.systemPrompt ?? ""}
                maxLength={12000}
                minLength={20}
                name="system_prompt"
                placeholder="Describe la empresa, servicios, tono, reglas y límites de este bot."
                required
                rows={12}
              />
              <small>Estas instrucciones solo se aplican a los números seleccionados para este bot.</small>
            </label>

            <label className="bot-field-full">
              Mensaje de bienvenida
              <textarea defaultValue={assistant?.welcomeMessage ?? ""} maxLength={2000} name="welcome_message" rows={4} />
            </label>

            <label className="bot-field-full">
              Mensaje de respaldo
              <textarea defaultValue={assistant?.fallbackMessage ?? ""} maxLength={2000} name="fallback_message" rows={4} />
            </label>

            <div className="bot-form-actions bot-field-full">
              <span><Bot aria-hidden="true" size={17} />{assistant ? "Editando bot existente" : "Creando bot nuevo"}</span>
              <button className="save-button" disabled={pending} type="submit">
                <Save aria-hidden="true" size={17} />
                {pending ? "Guardando..." : "Guardar bot y números"}
              </button>
            </div>
            <StateMessage state={state} />
          </form>
        </>
      ) : (
        <p className="empty-state">Conecta o registra primero un número de WhatsApp para conversaciones.</p>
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
