import { Bot, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { BotConfigurator } from "@/components/bot-configurator";
import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { saveCompanyAssistantConfiguration } from "./actions";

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
      .select("id, label, phone_number_id, assistant_id")
      .eq("company_id", membership.companyId)
      .eq("mode", "commercial")
      .eq("active", true),
  ]);

  const configuredAssistantId = numbers.data?.find(
    (number) => number.assistant_id
  )?.assistant_id;
  const assistant = assistants.data?.find(
    (candidate) => candidate.id === configuredAssistantId
  ) ?? assistants.data?.[0] ?? null;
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
        assistant={assistant ? {
          id: assistant.id,
          name: assistant.name,
          area: assistant.area,
          systemPrompt: assistant.system_prompt,
          welcomeMessage: assistant.welcome_message,
          fallbackMessage: assistant.fallback_message,
          active: assistant.active,
        } : null}
        companyId={membership.companyId}
        numbers={conversationNumbers}
        saveAction={saveCompanyAssistantConfiguration}
      />
    </div>
  );
}
