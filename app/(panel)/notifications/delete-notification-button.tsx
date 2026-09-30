"use client";

import { Trash2 } from "lucide-react";

import { deleteNotification } from "./actions";

export function DeleteNotificationButton({ notificationId }: { notificationId: string }) {
  return (
    <form
      action={deleteNotification}
      onSubmit={(event) => {
        if (!window.confirm("Esta notificación se eliminará definitivamente. ¿Continuar?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="notification_id" type="hidden" value={notificationId} />
      <button className="icon-action danger" title="Eliminar notificación" type="submit"><Trash2 aria-hidden="true" size={16} /><span className="sr-only">Eliminar notificación</span></button>
    </form>
  );
}