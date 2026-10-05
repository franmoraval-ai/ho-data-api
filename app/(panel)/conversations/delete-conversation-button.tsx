"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";

import {
  deleteClosedConversation,
  type ConversationDeleteState,
} from "./actions";

const initialState: ConversationDeleteState = {};

export function DeleteConversationButton({ conversationId }: { conversationId: string }) {
  const [state, action, pending] = useActionState(deleteClosedConversation, initialState);

  return (
    <form
      action={action}
      className="conversation-delete-form"
      onSubmit={(event) => {
        if (!window.confirm("Se eliminarán definitivamente esta conversación, sus mensajes y su oportunidad vinculada. El contacto y los expedientes se conservarán. ¿Continuar?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="conversation_id" type="hidden" value={conversationId} />
      <button className="table-action-button conversation-delete-button" disabled={pending} type="submit">
        <Trash2 aria-hidden="true" size={15} />Eliminar
      </button>
      {state.error ? <span className="form-message error">{state.error}</span> : null}
    </form>
  );
}