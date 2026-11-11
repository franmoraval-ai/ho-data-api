import { BellRing, Bot, CalendarClock, MessageSquareText, Smartphone, Users } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { saveAssistantConfiguration, setCompanyLifecycle } from "./actions";
import { BotConfigurator } from "@/components/bot-configurator";
import { ClientProfileEditor } from "./client-profile-editor";
import { ClientAccessLinker } from "./client-access-linker";
import { DashboardConfigurator } from "./dashboard-configurator";
import { WhatsAppConfigurator } from "./whatsapp-configurator";

const lifecycleLabels: Record<string, string> = {
  qualified: "Calificado",
  customer: "Cliente",
  paused: "Pausado",
  churned: "Finalizado",
};

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("es", { dateStyle: "long" }).format(new Date(`${value}T00:00:00`)) : "Sin definir";
}

function formatActivity(value: string | null | undefined) {
  return value ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Sin actividad registrada";
}

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ whatsapp?: string; access?: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const { id } = await params;
  const { whatsapp, access } = await searchParams;
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: client } = await supabase
    .from("companies")
    .select("id, name, lifecycle, service_status, commercial_status, primary_contact_name, primary_contact_email, primary_contact_phone, started_at, next_renewal_at, notes")
    .eq("id", id)
    .eq("is_internal", false)
    .in("lifecycle", ["customer", "paused", "churned"])
    .maybeSingle();

  if (!client) notFound();

  const [
    members,
    numbers,
    assistants,
    conversations,
    notifications,
    productCatalog,
    companyProducts,
    moduleCatalog,
    companyModules,
    notificationIntegrations,
  ] = await Promise.all([
    supabase.from("company_members").select("company_id", { count: "exact", head: true }).eq("company_id", id).eq("active", true),
    supabase.from("whatsapp_numbers").select("id, phone_number_id, waba_id, label, active, mode, assistant_id").eq("company_id", id),
    admin.from("assistants").select("id, name, area, system_prompt, welcome_message, fallback_message, active, created_at").eq("company_id", id).order("created_at"),
    supabase.from("conversations").select("id, last_message_at", { count: "exact" }).eq("company_id", id).order("last_message_at", { ascending: false, nullsFirst: false }).limit(1),
    supabase.from("notifications").select("company_id", { count: "exact", head: true }).eq("company_id", id),
    supabase.from("products").select("id, name, description, active").order("name"),
    supabase.from("company_products").select("product_id, status, started_at, ends_at").eq("company_id", id),
    supabase.from("dashboard_modules").select("id, name, slug, description, icon, active").order("name"),
    supabase.from("company_dashboard_modules").select("dashboard_module_id, enabled, position, config").eq("company_id", id),
    admin.from("whatsapp_notification_integrations").select("whatsapp_number_id, active, key_hint, rotated_at").eq("company_id", id),
  ]);

  const productAssignments = new Map(
    companyProducts.data?.map((product) => [product.product_id, product])
  );
  const moduleAssignments = new Map(
    companyModules.data?.map((module) => [module.dashboard_module_id, module])
  );
  const products = (productCatalog.data ?? []).flatMap((product) => {
    const assignment = productAssignments.get(product.id);
    if (!product.active && !assignment) return [];
    return [{
      id: product.id,
      name: product.name,
      description: product.description,
      catalogActive: product.active,
      status: assignment?.status ?? "paused",
      startedAt: assignment?.started_at ?? null,
      endsAt: assignment?.ends_at ?? null,
    }];
  });
  const modules = (moduleCatalog.data ?? []).flatMap((module, index) => {
    const assignment = moduleAssignments.get(module.id);
    if (!module.active && !assignment) return [];
    return [{
      id: module.id,
      name: module.name,
      slug: module.slug,
      description: module.description,
      icon: module.icon,
      catalogActive: module.active,
      enabled: assignment?.enabled ?? false,
      position: assignment?.position ?? index,
      config: (assignment?.config ?? {}) as Record<string, unknown>,
    }];
  }).sort((first, second) => first.position - second.position);
  const integrationByNumber = new Map(
    (notificationIntegrations.data ?? []).map((integration) => [
      integration.whatsapp_number_id,
      integration,
    ])
  );
  const whatsappNumbers = (numbers.data ?? []).map((number) => {
    const integration = integrationByNumber.get(number.id);
    return {
      id: number.id,
      phoneNumberId: number.phone_number_id,
      wabaId: number.waba_id,
      label: number.label,
      active: number.active,
      mode: number.mode,
      assistantId: number.assistant_id,
      integration: integration ? {
        active: integration.active,
        keyHint: integration.key_hint,
        rotatedAt: integration.rotated_at,
      } : null,
    };
  });

  const conversationNumbers = whatsappNumbers
    .filter((number) => number.mode === "commercial")
    .map((number) => ({
      id: number.id,
      label: number.label,
      phoneNumberId: number.phoneNumberId,
      assistantId: number.assistantId,
    }));

  const metrics = [
    { label: "Usuarios", value: members.count ?? 0, icon: Users },
    { label: "WhatsApp", value: whatsappNumbers.length, icon: Smartphone },
    { label: "Asistentes", value: assistants.data?.length ?? 0, icon: Bot },
    { label: "Conversaciones", value: conversations.count ?? 0, icon: MessageSquareText },
  ];

  return (
    <div className="page-stack">
      <div className="detail-breadcrumb"><Link href="/clients">Clientes</Link><span>/</span><span>{client.name}</span></div>
      {access === "invited" ? <p className="form-message" role="status">Empresa creada e invitación enviada al propietario.</p> : null}
      {access === "email_error" ? <p className="form-message error" role="alert">El acceso quedó asignado, pero el correo no se pudo enviar. Reintenta la invitación desde la cuenta del cliente.</p> : null}
      {access && !["invited", "email_error"].includes(access) ? <p className="form-message error" role="alert">La empresa se creó, pero el acceso inicial no pudo completarse. No vuelvas a crearla; revisa la configuración y reintenta la invitación.</p> : null}
      <header className="page-header client-detail-header">
        <div><p className="eyebrow">Ficha 360</p><h1>{client.name}</h1><p>{client.primary_contact_name ?? "Contacto principal por definir"}{client.primary_contact_email ? ` · ${client.primary_contact_email}` : ""}</p></div>
        <div className="detail-statuses">
          <span className={`stage-badge lifecycle-${client.lifecycle}`}>{lifecycleLabels[client.lifecycle] ?? client.lifecycle}</span>
          <form action={setCompanyLifecycle} className="lifecycle-form">
            <input name="company_id" type="hidden" value={client.id} />
            <select defaultValue={client.lifecycle} name="lifecycle" title="Ciclo de vida del cliente"><option value="customer">Cliente activo</option><option value="paused">Pausado</option><option value="churned">Finalizado</option></select>
            <button className="table-action-button" type="submit">Actualizar estado</button>
          </form>
        </div>
      </header>
      <section className="metric-grid client-metrics" aria-label="Métricas del cliente">
        {metrics.map(({ label, value, icon: Icon }) => <article className="metric-card" key={label}><div className="metric-icon"><Icon aria-hidden="true" size={21} /></div><span>{label}</span><strong>{value.toLocaleString("es")}</strong></article>)}
      </section>
      <ClientAccessLinker companyId={id} />
      <ClientProfileEditor client={{
        id: client.id,
        name: client.name,
        primaryContactName: client.primary_contact_name,
        primaryContactEmail: client.primary_contact_email,
        primaryContactPhone: client.primary_contact_phone,
        startedAt: client.started_at,
        nextRenewalAt: client.next_renewal_at,
        notes: client.notes,
      }} />
      <section className="client-detail-grid">
        <div className="content-panel">
          <div className="section-heading"><div><p className="eyebrow">Relación comercial</p><h2>Resumen del servicio</h2></div><CalendarClock aria-hidden="true" size={22} /></div>
          <dl className="account-details detail-definition-list">
            <div><dt>Inicio</dt><dd>{formatDate(client.started_at)}</dd></div>
            <div><dt>Renovación</dt><dd>{formatDate(client.next_renewal_at)}</dd></div>
            <div><dt>Estado comercial</dt><dd>{client.commercial_status}</dd></div>
            <div><dt>Última actividad</dt><dd>{formatActivity(conversations.data?.[0]?.last_message_at)}</dd></div>
            <div><dt>Teléfono principal</dt><dd>{client.primary_contact_phone ?? "Sin definir"}</dd></div>
          </dl>
        </div>
        <div className="content-panel client-notes-panel">
          <div className="section-heading"><div><p className="eyebrow">Seguimiento</p><h2>Notas e incidencias</h2></div><BellRing aria-hidden="true" size={22} /></div>
          <p>{client.notes ?? "No hay notas registradas para este cliente."}</p>
          <div className="alert-summary"><strong>{notifications.count ?? 0}</strong><span>alertas registradas</span></div>
        </div>
      </section>
      <WhatsAppConfigurator
        companyId={id}
        connectionStatus={whatsapp}
        embeddedSignupEnabled={Boolean(
          process.env.META_APP_ID &&
          process.env.META_EMBEDDED_SIGNUP_CONFIG_ID &&
          process.env.META_EMBEDDED_SIGNUP_REDIRECT_URI &&
          process.env.META_OAUTH_STATE_SECRET &&
          process.env.META_TOKEN_ENCRYPTION_KEY
        )}
        numbers={whatsappNumbers}
      />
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
        companyId={id}
        numbers={conversationNumbers}
        saveAction={saveAssistantConfiguration}
      />
      <DashboardConfigurator companyId={id} modules={modules} products={products} />
    </div>
  );
}
