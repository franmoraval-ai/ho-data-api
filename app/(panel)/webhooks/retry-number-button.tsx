"use client";

import { RefreshCw } from "lucide-react";

import { retryFailedWebhookEventsForNumber } from "./actions";

export function RetryNumberButton({ count, whatsappNumberId }: { count: number; whatsappNumberId: string }) {
  if (count < 1) return null;
  return (
    <form action={retryFailedWebhookEventsForNumber}>
      <input name="whatsapp_number_id" type="hidden" value={whatsappNumberId} />
      <button className="table-action-button" onClick={(event) => {
        if (!window.confirm(`Se reintentará${count === 1 ? "" : "n"} ${count} evento${count === 1 ? "" : "s"} fallido${count === 1 ? "" : "s"} de este número. ¿Continuar?`)) event.preventDefault();
      }} type="submit"><RefreshCw aria-hidden="true" size={15} />Reintentar todos</button>
    </form>
  );
}
