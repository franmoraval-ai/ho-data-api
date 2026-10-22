import { Archive, ArrowLeft, Ban, Bot, BriefcaseBusiness, Building2, MessageSquareText, Phone, Play, UserRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";
import { closeConversation, resumeConversationAutomation, sendConversationToApplications } from "./actions";
import { ConversationComposer } from "./conversation-composer";
import { DeleteConversationButton } from "./delete-conversation-button";
import { ConversationInbox, type ConversationInboxItem } from "./conversation-inbox";
import { ConversationLiveRefresh } from "./conversation-live-refresh";
import { MessageContent } from "./message-content";
import { MessageModerationActions } from "./message-moderation-actions";

const stageLabels: Record<string, string> = {
  new: "Nuevo",
  qualified: "Calificado",
  follow_up: "Seguimiento",
  demo: "Demo",
  proposal: "Propuesta",
  won: "Ganado",
  lost: "Perdido",
};

type ConversationAttentionRow = {
  conversation_id: string;
  last_direction: string;
  message_at: string;
  wait_minutes: number;
};

export default async function ConversationsPage({ searchParams }: {
  searchParams: Promise<{ conversation?: string; closed?: string; whatsapp?: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.isInternal && !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))) {
    redirect("/dashboard");
  }

  const resolvedSearchParams = await searchParams;
  const showClosed = resolvedSearchParams.closed === "true";

  const supabase = await createClient();
  const { data: whatsappNumbers } = await supabase
    .from("whatsapp_numbers")
    .select("id, label, phone_number_id, assistant_id, response_sla_minutes")
    .eq("company_id", membership.companyId)
    .eq("active", true)
    .order("label", { ascending: true, nullsFirst: false });
  const { data: recruitmentJobs } = await supabase
    .from("recruitment_job_openings")
    .select("id, title")
    .eq("company_id", membership.companyId)
    .eq("status", "published")
    .or(`closes_at.is.null,closes_at.gte.${new Date().toISOString()}`)
    .order("created_at", { ascending: false });

  const requestedWhatsAppNumberId = resolvedSearchParams.whatsapp;
  const configuredWhatsAppNumberId = whatsappNumbers?.find((number) => number.assistant_id)?.id
    ?? whatsappNumbers?.[0]?.id
    ?? null;
  const selectedWhatsAppNumberId = whatsappNumbers?.some((number) => number.id === requestedWhatsAppNumberId)
    ? requestedWhatsAppNumberId ?? configuredWhatsAppNumberId
    : configuredWhatsAppNumberId;
  const selectedResponseSlaMinutes = whatsappNumbers?.find((number) => number.id === selectedWhatsAppNumberId)?.response_sla_minutes ?? 30;

  let conversationsQuery = supabase
    .from("conversations")
    .select("id, contact_id, whatsapp_number_id, topic, status, is_active, automation_paused, last_message_at, updated_at")
    .eq("company_id", membership.companyId)
    .eq("is_active", !showClosed);
  if (selectedWhatsAppNumberId) {
    conversationsQuery = conversationsQuery.eq("whatsapp_number_id", selectedWhatsAppNumberId);
  }
  const { data: conversations } = await conversationsQuery
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(100);

  const conversationIds = (conversations ?? []).map((item) => item.id);
  const contactIds = [...new Set((conversations ?? []).map((item) => item.contact_id))];
  const [contactResult, attentionResult] = await Promise.all([
    contactIds.length ? supabase
        .from("contacts")
        .select("id, name, phone_number, updated_at")
        .eq("company_id", membership.companyId)
        .in("id", contactIds) : Promise.resolve({ data: [] }),
    !showClosed && conversationIds.length ? supabase.rpc("get_conversation_attention", {
      target_company_id: membership.companyId,
      target_conversation_ids: conversationIds,
    }) : Promise.resolve({ data: [] }),
  ]);
  const contacts = contactResult.data;
  const contactsById = new Map((contacts ?? []).map((contact) => [contact.id, contact]));
  const latestMessageByConversation = new Map<string, ConversationAttentionRow>(
    ((attentionResult.data ?? []) as ConversationAttentionRow[]).map((item) => [item.conversation_id, item])
  );
  const conversationItems = (conversations ?? []).map((conversation) => {
    const contact = contactsById.get(conversation.contact_id);
    const latestMessage = latestMessageByConversation.get(conversation.id);
    const waitMinutes = latestMessage?.last_direction === "inbound"
      ? latestMessage.wait_minutes
      : 0;
    return {
      id: conversation.id,
      contactName: contact?.name ?? null,
      phoneNumber: contact?.phone_number ?? null,
      topic: conversation.topic,
      activityAt: conversation.last_message_at ?? conversation.updated_at,
      attention: latestMessage?.last_direction === "inbound"
        ? waitMinutes >= selectedResponseSlaMinutes ? "overdue" as const : "unanswered" as const
        : "clear" as const,
      waitMinutes,
    } satisfies ConversationInboxItem;
  }).sort(
    (first, second) =>
      new Date(second.activityAt).getTime() - new Date(first.activityAt).getTime()
  );

  const requestedId = resolvedSearchParams.conversation;
  const selectedConversation =
    conversations?.find((item) => item.id === requestedId)
      ?? conversations?.find((item) => item.id === conversationItems[0]?.id)
      ?? null;
  const selectedContact = selectedConversation
    ? contactsById.get(selectedConversation.contact_id)
    : null;

  const [messagesResult, leadResult] = selectedConversation
    ? await Promise.all([
        supabase
          .from("messages")
          .select("id, direction, message_text, message_type, status, moderation_status, created_at")
          .eq("company_id", membership.companyId)
          .eq("conversation_id", selectedConversation.id)
          .neq("moderation_status", "deleted")
          .order("created_at", { ascending: true })
          .limit(200),
        supabase
          .from("leads")
          .select("id, business_name, contact_person, need_summary, interest, stage, qualified, human_followup, updated_at")
          .eq("company_id", membership.companyId)
          .eq("conversation_id", selectedConversation.id)
          .limit(1)
          .maybeSingle(),
      ])
    : [{ data: [] }, { data: null }];
  const lead = leadResult.data;
  const numberQuery = selectedWhatsAppNumberId ? `whatsapp=${encodeURIComponent(selectedWhatsAppNumberId)}` : "";
  const archiveHref = showClosed
    ? `/conversations${numberQuery ? `?${numberQuery}` : ""}`
    : `/conversations?closed=true${numberQuery ? `&${numberQuery}` : ""}`;

  return (
    <div className="page-stack conversation-page">
      <ConversationLiveRefresh />
      <header className="page-header">
        <div>
          <p className="eyebrow">WhatsApp CRM</p>
          <h1>{showClosed ? "Historial de conversaciones" : "Conversaciones"}</h1>
          <p>{showClosed ? "Conversaciones cerradas con sus mensajes y contexto conservados." : "Mensajes, contexto comercial y contacto en una sola bandeja."}</p>
        </div>
        <div className="page-header-actions">
          <form className="conversation-number-filter" method="get">
            {showClosed ? <input name="closed" type="hidden" value="true" /> : null}
            <label>
              <span className="sr-only">Número de WhatsApp</span>
              <select defaultValue={selectedWhatsAppNumberId ?? ""} name="whatsapp">
                {(whatsappNumbers ?? []).map((number) => (
                  <option key={number.id} value={number.id}>{number.label?.trim() || number.phone_number_id}</option>
                ))}
              </select>
            </label>
            <button className="table-action-button" type="submit">Cambiar número</button>
          </form>
          <span className="record-count">{conversations?.length ?? 0} {showClosed ? "cerradas" : "activas"}</span>
          <Link className="archive-toggle" href={archiveHref}>{showClosed ? <ArrowLeft aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}{showClosed ? "Volver a activas" : "Ver historial"}</Link>
        </div>
      </header>

      {conversations?.length && selectedConversation ? (
        <section className="conversation-workspace">
          <ConversationInbox
            closed={showClosed}
            conversations={conversationItems}
            selectedId={selectedConversation.id}
            whatsappNumberId={selectedWhatsAppNumberId}
          />

          <div className="conversation-thread">
            <header>
              <div><strong>{selectedContact?.name ?? "Contacto sin nombre"}</strong><span>{selectedConversation.topic ?? "Conversación sin tema"}</span></div>
              <div className="conversation-thread-actions">
                <span className={selectedConversation.is_active ? "status-dot active" : "status-dot"}>
                  {selectedConversation.is_active ? "Activa" : "Cerrada"}
                </span>
                {!showClosed && selectedConversation.automation_paused ? (
                  <form action={resumeConversationAutomation}>
                    <input name="conversation_id" type="hidden" value={selectedConversation.id} />
                    <button className="table-action-button" type="submit">
                      <Play aria-hidden="true" size={15} />Reanudar bot
                    </button>
                  </form>
                ) : !showClosed ? (
                  <span className="status-dot active"><Bot aria-hidden="true" size={14} />Bot activo</span>
                ) : null}
                {(recruitmentJobs ?? []).length ? (
                  <form action={sendConversationToApplications} className="conversation-case-form">
                    <input name="conversation_id" type="hidden" value={selectedConversation.id} />
                    <select aria-label="Vacante para la postulación" name="job_id" required>
                      {(recruitmentJobs ?? []).map((job) => (
                        <option key={job.id} value={job.id}>{job.title}</option>
                      ))}
                    </select>
                    <button className="table-action-button" type="submit">
                      <BriefcaseBusiness aria-hidden="true" size={15} />Enviar a postulaciones
                    </button>
                  </form>
                ) : null}
                {showClosed ? <DeleteConversationButton conversationId={selectedConversation.id} /> : <form action={closeConversation}><input name="conversation_id" type="hidden" value={selectedConversation.id} /><button className="table-action-button" type="submit"><Archive aria-hidden="true" size={15} />Cerrar conversación</button></form>}
              </div>
            </header>
            <div className="message-stream">
              {messagesResult.data?.length ? messagesResult.data.map((message) => (
                <article className={message.direction === "outbound" ? "message-bubble outbound" : "message-bubble inbound"} key={message.id}>
                  {message.moderation_status === "voided" ? <p className="message-voided"><Ban aria-hidden="true" size={14} />Mensaje anulado</p> : <MessageContent id={message.id} text={message.message_text} type={message.message_type} />}
                  <footer><time dateTime={message.created_at}>{formatMessageDate(message.created_at)}</time><span>{message.moderation_status === "voided" ? "Anulado" : message.direction === "outbound" ? message.status ?? "Enviado" : "Recibido"}</span></footer>
                  {message.moderation_status === "active" ? <MessageModerationActions messageId={message.id} outbound={message.direction === "outbound"} /> : null}
                </article>
              )) : (
                <div className="empty-state compact"><MessageSquareText aria-hidden="true" size={26} /><p>Sin mensajes registrados.</p></div>
              )}
            </div>
            {!showClosed ? <ConversationComposer conversationId={selectedConversation.id} /> : null}
          </div>

          <aside className="conversation-context">
            <div className="context-section">
              <p className="eyebrow">Contacto</p>
              <span className="context-icon"><UserRound aria-hidden="true" size={19} /></span>
              <h2>{selectedContact?.name ?? lead?.contact_person ?? "Sin nombre"}</h2>
              <p><Phone aria-hidden="true" size={14} />{selectedContact?.phone_number ?? "Sin teléfono"}</p>
              <p><Building2 aria-hidden="true" size={14} />{lead?.business_name ?? "Empresa no indicada"}</p>
            </div>
            <div className="context-section">
              <p className="eyebrow">Oportunidad</p>
              {lead ? (
                <>
                  <span className={`stage-badge stage-${lead.stage ?? "new"}`}>{stageLabels[lead.stage ?? "new"] ?? lead.stage}</span>
                  <h3>{lead.interest ?? "Interés por definir"}</h3>
                  <p className="context-summary">{lead.need_summary ?? "Sin resumen comercial."}</p>
                  {lead.human_followup ? <span className="follow-up-badge">Seguimiento humano</span> : null}
                </>
              ) : <p className="context-summary">Sin oportunidad asociada.</p>}
            </div>
          </aside>
        </section>
      ) : (
        <section className="data-panel empty-state">
          <MessageSquareText aria-hidden="true" size={28} />
          <h2>{showClosed ? "No hay conversaciones cerradas" : "No hay conversaciones activas"}</h2>
          <p>{showClosed ? "Las conversaciones cerradas aparecerán aquí." : "Los mensajes recibidos abrirán una conversación aquí."}</p>
        </section>
      )}
    </div>
  );
}

function formatMessageDate(value: string) {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
