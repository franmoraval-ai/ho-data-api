"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

export type ConversationInboxItem = {
  id: string;
  contactName: string | null;
  phoneNumber: string | null;
  topic: string | null;
  activityAt: string;
  attention: "clear" | "unanswered" | "overdue";
  waitMinutes: number;
};

type AttentionFilter = "all" | "unanswered" | "overdue";

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" }).format(new Date(value));
}

export function ConversationInbox({
  closed,
  conversations,
  selectedId,
  whatsappNumberId,
}: {
  closed: boolean;
  conversations: ConversationInboxItem[];
  selectedId: string;
  whatsappNumberId: string | null;
}) {
  const [query, setQuery] = useState("");
  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter>("all");
  const deferredQuery = normalizeSearch(useDeferredValue(query.trim()));
  const visibleConversations = conversations.filter((conversation) => {
    if (attentionFilter === "overdue" && conversation.attention !== "overdue") return false;
    if (attentionFilter === "unanswered" && conversation.attention === "clear") return false;
    if (!deferredQuery) return true;
    return normalizeSearch(`${conversation.contactName ?? ""} ${conversation.phoneNumber ?? ""} ${conversation.topic ?? ""}`).includes(deferredQuery);
  });

  return (
    <aside className={closed ? "conversation-inbox closed" : "conversation-inbox"} aria-label="Lista de conversaciones">
      <header><strong>{closed ? "Historial" : "Bandeja"}</strong><span aria-live="polite">{visibleConversations.length}</span></header>
      <label className="conversation-search">
        <Search aria-hidden="true" size={15} />
        <span className="sr-only">Buscar conversaciones</span>
        <input onChange={(event) => setQuery(event.target.value)} placeholder="Buscar contacto o tema" type="search" value={query} />
        {query ? <button aria-label="Limpiar búsqueda" onClick={() => setQuery("")} type="button"><X aria-hidden="true" size={14} /></button> : null}
      </label>
      {!closed ? <div className="conversation-attention-filters" role="group" aria-label="Filtrar conversaciones pendientes">
        <button aria-pressed={attentionFilter === "all"} onClick={() => setAttentionFilter("all")} type="button">Todas</button>
        <button aria-pressed={attentionFilter === "unanswered"} onClick={() => setAttentionFilter("unanswered")} type="button">Sin respuesta <span>{conversations.filter((item) => item.attention !== "clear").length}</span></button>
        <button aria-pressed={attentionFilter === "overdue"} onClick={() => setAttentionFilter("overdue")} type="button">Rezagadas <span>{conversations.filter((item) => item.attention === "overdue").length}</span></button>
      </div> : null}
      <div>
        {visibleConversations.length ? visibleConversations.map((conversation) => {
          const active = conversation.id === selectedId;
          return (
            <Link aria-current={active ? "page" : undefined} className={`inbox-item attention-${conversation.attention}${active ? " active" : ""}`} href={conversationHref(conversation.id, closed, whatsappNumberId)} key={conversation.id}>
              <span className="contact-avatar">{(conversation.contactName ?? conversation.phoneNumber ?? "C").charAt(0).toUpperCase()}</span>
              <span><strong>{conversation.contactName ?? "Contacto sin nombre"}</strong><small>{conversation.topic ?? "Conversación sin tema"}</small>{conversation.attention !== "clear" ? <em className={`conversation-attention-badge ${conversation.attention}`}>{conversation.attention === "overdue" ? `Rezagada · ${formatWait(conversation.waitMinutes)}` : "Sin respuesta"}</em> : null}</span>
              <time dateTime={conversation.activityAt}>{formatShortDate(conversation.activityAt)}</time>
            </Link>
          );
        }) : <div className="conversation-search-empty">Sin coincidencias</div>}
      </div>
    </aside>
  );
}

function formatWait(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}

function conversationHref(conversationId: string, closed: boolean, whatsappNumberId: string | null) {
  const params = new URLSearchParams({ conversation: conversationId });
  if (closed) params.set("closed", "true");
  if (whatsappNumberId) params.set("whatsapp", whatsappNumberId);
  return `/conversations?${params.toString()}`;
}
