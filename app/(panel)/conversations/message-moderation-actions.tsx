"use client";
import { Ban, Trash2 } from "lucide-react";
import { moderateConversationMessage } from "./actions";

export function MessageModerationActions({ messageId, outbound }: { messageId: string; outbound: boolean }) {
  function confirmAction(event: React.FormEvent<HTMLFormElement>) {
    const operation = new FormData(event.currentTarget).get("operation");
    const prompt = operation === "void"
      ? "¿Anular este mensaje? El contenido se ocultará, pero se conservará para auditoría."
      : "¿Borrar este mensaje del panel? Se conservará únicamente para auditoría.";
    if (!window.confirm(prompt)) event.preventDefault();
  }
  return <div className="message-moderation-actions">
    {outbound ? <form action={moderateConversationMessage} onSubmit={confirmAction}>
      <input name="message_id" type="hidden" value={messageId} /><input name="operation" type="hidden" value="void" />
      <button title="Anular mensaje" type="submit"><Ban aria-hidden="true" size={12} />Anular</button>
    </form> : null}
    <form action={moderateConversationMessage} onSubmit={confirmAction}>
      <input name="message_id" type="hidden" value={messageId} /><input name="operation" type="hidden" value="delete" />
      <button title="Borrar del panel" type="submit"><Trash2 aria-hidden="true" size={12} />Borrar</button>
    </form>
  </div>;
}
