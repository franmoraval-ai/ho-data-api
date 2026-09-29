import { Archive, ArrowLeft, Building2, MessageSquareText, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";
import { closeConversation } from "./actions";

const stageLabels: Record<string, string> = {
  new: "Nuevo",
  qualified: "Calificado",
  follow_up: "Seguimiento",
  demo: "Demo",
  proposal: "Propuesta",
  won: "Ganado",
  lost: "Perdido",
};

export default async function ConversationsPage({ searchParams }: {
  searchParams: Promise<{ conversation?: string; closed?: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.isInternal && !(await hasCompanyDashboardModule(membership.companyId, "conversaciones"))) {
    redirect("/dashboard");
  }

  const resolvedSearchParams = await searchParams;
  const showClosed = resolvedSearchParams.closed === "true";

  const supabase = await createClient();
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, contact_id, topic, status, is_active, last_message_at, updated_at")
    .eq("company_id", membership.companyId)
    .eq("is_active", !showClosed)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(100);

  const contactIds = [...new Set((conversations ?? []).map((item) => item.contact_id))];
  const { data: contacts } = contactIds.length
    ? await supabase
        .from("contacts")
        .select("id, name, phone_number, updated_at")
        .eq("company_id", membership.companyId)
        .in("id", contactIds)
    : { data: [] };
  const contactsById = new Map((contacts ?? []).map((contact) => [contact.id, contact]));

  const requestedId = resolvedSearchParams.conversation;
  const selectedConversation =
    conversations?.find((item) => item.id === requestedId) ?? conversations?.[0] ?? null;
  const selectedContact = selectedConversation
    ? contactsById.get(selectedConversation.contact_id)
    : null;

  const [messagesResult, leadResult] = selectedConversation
    ? await Promise.all([
        supabase
          .from("messages")
          .select("id, direction, message_text, message_type, status, created_at")
          .eq("company_id", membership.companyId)
          .eq("conversation_id", selectedConversation.id)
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

  return (
    <div className="page-stack conversation-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">WhatsApp CRM</p>
          <h1>{showClosed ? "Historial de conversaciones" : "Conversaciones"}</h1>
          <p>{showClosed ? "Conversaciones cerradas con sus mensajes y contexto conservados." : "Mensajes, contexto comercial y contacto en una sola bandeja."}</p>
        </div>
        <div className="page-header-actions">
          <span className="record-count">{conversations?.length ?? 0} {showClosed ? "cerradas" : "activas"}</span>
          <Link className="archive-toggle" href={showClosed ? "/conversations" : "/conversations?closed=true"}>{showClosed ? <ArrowLeft aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}{showClosed ? "Volver a activas" : "Ver historial"}</Link>
        </div>
      </header>

      {conversations?.length && selectedConversation ? (
        <section className="conversation-workspace">
          <aside className="conversation-inbox" aria-label="Lista de conversaciones">
            <header><strong>{showClosed ? "Historial" : "Bandeja"}</strong><span>{conversations.length}</span></header>
            <div>
              {conversations.map((conversation) => {
                const contact = contactsById.get(conversation.contact_id);
                const active = conversation.id === selectedConversation.id;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={active ? "inbox-item active" : "inbox-item"}
                    href={`/conversations?${showClosed ? "closed=true&" : ""}conversation=${conversation.id}`}
                    key={conversation.id}
                  >
                    <span className="contact-avatar">
                      {(contact?.name ?? contact?.phone_number ?? "C").charAt(0).toUpperCase()}
                    </span>
                    <span>
                      <strong>{contact?.name ?? "Contacto sin nombre"}</strong>
                      <small>{conversation.topic ?? "Conversación sin tema"}</small>
                    </span>
                    <time dateTime={conversation.last_message_at ?? conversation.updated_at}>
                      {formatShortDate(conversation.last_message_at ?? conversation.updated_at)}
                    </time>
                  </Link>
                );
              })}
            </div>
          </aside>

          <div className="conversation-thread">
            <header>
              <div><strong>{selectedContact?.name ?? "Contacto sin nombre"}</strong><span>{selectedConversation.topic ?? "Conversación sin tema"}</span></div>
              <div className="conversation-thread-actions">
                <span className={selectedConversation.is_active ? "status-dot active" : "status-dot"}>
                  {selectedConversation.is_active ? "Activa" : selectedConversation.status ?? "Cerrada"}
                </span>
                {!showClosed ? <form action={closeConversation}><input name="conversation_id" type="hidden" value={selectedConversation.id} /><button className="table-action-button" type="submit"><Archive aria-hidden="true" size={15} />Cerrar conversación</button></form> : null}
              </div>
            </header>
            <div className="message-stream">
              {messagesResult.data?.length ? messagesResult.data.map((message) => (
                <article className={message.direction === "outbound" ? "message-bubble outbound" : "message-bubble inbound"} key={message.id}>
                  <p>{message.message_text ?? `[${message.message_type ?? "mensaje"}]`}</p>
                  <footer><time dateTime={message.created_at}>{formatMessageDate(message.created_at)}</time><span>{message.direction === "outbound" ? message.status ?? "Enviado" : "Recibido"}</span></footer>
                </article>
              )) : (
                <div className="empty-state compact"><MessageSquareText aria-hidden="true" size={26} /><p>Sin mensajes registrados.</p></div>
              )}
            </div>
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

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" }).format(new Date(value));
}

function formatMessageDate(value: string) {
  return new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}