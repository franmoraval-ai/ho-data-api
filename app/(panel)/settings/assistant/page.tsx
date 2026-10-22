import { Bot, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { BotConfigurator } from "@/components/bot-configurator";
import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { saveCompanyAssistantConfiguration, saveWhatsAppNumberSla } from "./actions";

export default async function AssistantSettingsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageUsers(membership.role)) {
    redirect("/settings");
  }

  const supabase = await createClient();
  const [assistants, numbers] = await Promise.all([
    supabase
      .from("assistants")
      .select("id, name, area, system_prompt, welcome_message, fallback_message, active, created_at")
      .eq("company_id", membership.companyId)
      .order("created_at"),
    supabase
      .from("whatsapp_numbers")
      .select("id, label, phone_number_id, assistant_id, response_sla_minutes")
      .eq("company_id", membership.companyId)
      .eq("mode", "commercial")
      .eq("active", true),
  ]);

  const conversationNumbers = (numbers.data ?? []).map((number) => ({
    id: number.id,
    label: number.label,
    phoneNumberId: number.phone_number_id,
    assistantId: number.assistant_id,
  }));

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Centro de comando</p>
          <h1>Asistente de WhatsApp</h1>
          <p>
            Administra el bot {membership.isInternal ? "comercial" : ""} de {membership.companyName}.
          </p>
        </div>
        <span className="role-pill">
          <ShieldCheck aria-hidden="true" size={17} />
          Solo administradores
        </span>
      </header>

      <section className="content-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Alcance del acceso</p>
            <h2>Control empresarial</h2>
          </div>
          <Bot aria-hidden="true" size={23} />
        </div>
        <p className="settings-assistant-intro">
          Puedes encender o apagar las respuestas automáticas y editar el
          comportamiento del asistente. La conexión con Meta y las credenciales
          permanecen bajo administración de HO Data.
        </p>
      </section>

      <BotConfigurator
        assistants={(assistants.data ?? []).map((assistant) => ({
          id: assistant.id,
          name: assistant.name,
          area: assistant.area,
          systemPrompt: assistant.system_prompt,
          welcomeMessage: assistant.welcome_message,
          fallbackMessage: assistant.fallback_message,
          active: assistant.active,
        }))}
        companyId={membership.companyId}
        numbers={conversationNumbers}
        saveAction={saveCompanyAssistantConfiguration}
      />

      <section className="content-panel">
        <div className="section-heading"><div><p className="eyebrow">Nivel de servicio</p><h2>Tiempo máximo de respuesta</h2><p>La conversación se marcará atrasada cuando supere el límite definido para su número.</p></div></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Número</th><th>Límite</th><th>Acción</th></tr></thead><tbody>
          {(numbers.data ?? []).map((number) => <tr key={number.id}><td>{number.label?.trim() || number.phone_number_id}</td><td><form action={saveWhatsAppNumberSla} className="conversation-number-filter"><input name="whatsapp_number_id" type="hidden" value={number.id} /><label><span className="sr-only">Minutos máximos de respuesta</span><input defaultValue={number.response_sla_minutes} max={1440} min={5} name="response_sla_minutes" required type="number" /></label><span>minutos</span><button className="table-action-button" type="submit">Guardar SLA</button></form></td><td>Entre 5 minutos y 24 horas</td></tr>)}
        </tbody></table></div>
      </section>
    </div>
  );
}
