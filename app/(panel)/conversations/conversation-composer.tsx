"use client";

import { LoaderCircle, Paperclip, Send, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { sendConversationReply, type ConversationReplyState } from "./actions";

const initialState: ConversationReplyState = {};

export function ConversationComposer({ conversationId }: { conversationId: string }) {
  const [state, action, pending] = useActionState(sendConversationReply, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
      const resetAttachment = window.setTimeout(() => setFileName(null), 0);
      return () => window.clearTimeout(resetAttachment);
    }
  }, [state]);

  return (
    <form action={action} className="conversation-composer" ref={formRef}>
      <input name="conversation_id" type="hidden" value={conversationId} />
      {fileName && <div className="conversation-attachment-preview">
        <Paperclip aria-hidden="true" size={14} />
        <span>{fileName}</span>
        <button type="button" aria-label="Quitar archivo" onClick={() => {
          if (fileRef.current) fileRef.current.value = "";
          setFileName(null);
        }}><X aria-hidden="true" size={14} /></button>
      </div>}
      <div className="conversation-composer-field">
        <label className="conversation-attach-button" title="Adjuntar archivo">
          <Paperclip aria-hidden="true" size={18} />
          <span className="sr-only">Adjuntar archivo</span>
          <input
            ref={fileRef}
            type="file"
            name="attachment"
            disabled={pending}
            accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt"
            onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
          />
        </label>
        <textarea
          aria-label="Escribir respuesta"
          disabled={pending}
          maxLength={4096}
          name="message_text"
          placeholder="Escribe una respuesta"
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
