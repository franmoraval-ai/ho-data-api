import { MessageSquareText } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ConversationsPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  const supabase = await createClient();
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, topic, status, is_active, last_message_at, updated_at")
    .eq("company_id", membership.companyId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(50);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">WhatsApp</p>
          <h1>Conversaciones</h1>
          <p>Actividad reciente de los canales conectados.</p>
        </div>
        <span className="record-count">
          {conversations?.filter((item) => item.is_active).length ?? 0} activas
        </span>
      </header>

      <section className="data-panel conversation-list">
        {conversations?.length ? (
          conversations.map((conversation) => (
            <article className="conversation-row" key={conversation.id}>
              <span className="row-icon">
                <MessageSquareText aria-hidden="true" size={19} />
              </span>
              <div>
                <strong>{conversation.topic ?? "Conversación sin tema"}</strong>
                <span>
                  {conversation.last_message_at
                    ? new Intl.DateTimeFormat("es", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(conversation.last_message_at))
                    : "Sin actividad registrada"}
                </span>
              </div>
              <span
                className={conversation.is_active ? "status-dot active" : "status-dot"}
              >
                {conversation.is_active ? "Activa" : conversation.status ?? "Cerrada"}
              </span>
            </article>
          ))
        ) : (
          <div className="empty-state">
            <MessageSquareText aria-hidden="true" size={28} />
            <h2>No hay conversaciones</h2>
            <p>Los mensajes recibidos aparecerán aquí.</p>
          </div>
        )}
      </section>
    </div>
  );
}
