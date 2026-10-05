"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

import { sendConversationReply, type ConversationReplyState } from "./actions";

const initialState: ConversationReplyState = {};

export function ConversationComposer({ conversationId }: { conversationId: string }) {
  const [state, action, pending] = useActionState(sendConversationReply, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form action={action} className="conversation-composer" ref={formRef}>
      <input name="conversation_id" type="hidden" value={conversationId} />
      <div className="conversation-composer-field">
        <textarea
          aria-label="Escribir respuesta"
          disabled={pending}
          maxLength={4096}
          name="message_text"
          placeholder="Escribe una respuesta"
          required
          rows={2}
        />
        <button aria-label="Enviar respuesta" disabled={pending} title="Enviar respuesta" type="submit">
          {pending ? <LoaderCircle aria-hidden="true" className="spin" size={18} /> : <Send aria-hidden="true" size={18} />}
        </button>
      </div>
      <p aria-live="polite" className={state.error ? "composer-feedback error" : "composer-feedback"}>
        {state.error ?? state.success ?? ""}
      </p>
    </form>
  );
}