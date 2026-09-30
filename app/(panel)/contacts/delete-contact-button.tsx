"use client";

import { Trash2 } from "lucide-react";

import { deleteContactPermanently } from "./actions";

export function DeleteContactButton({ contactId }: { contactId: string }) {
  return (
    <form
      action={deleteContactPermanently}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          "Se eliminarán definitivamente el contacto, sus mensajes, conversaciones, oportunidades, notificaciones y payloads webhook. Esta acción no se puede deshacer. ¿Continuar?"
        );
        if (!confirmed) event.preventDefault();
      }}
    >
      <input name="contact_id" type="hidden" value={contactId} />
      <button className="icon-action danger" title="Eliminar contacto definitivamente" type="submit"><Trash2 aria-hidden="true" size={16} /><span className="sr-only">Eliminar contacto definitivamente</span></button>
    </form>
  );
}