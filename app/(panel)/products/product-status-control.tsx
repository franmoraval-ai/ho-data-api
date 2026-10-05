"use client";

import { useActionState } from "react";

import { updateProductStatus, type ProductStatusState } from "./actions";

const initialState: ProductStatusState = {};

export function ProductStatusControl({ id, active }: { id: string; active: boolean }) {
  const [state, action, pending] = useActionState(updateProductStatus, initialState);

  return (
    <form action={action} className="product-status-control">
      <input name="product_id" type="hidden" value={id} />
      <input name="active" type="hidden" value={String(!active)} />
      <button className="archive-toggle" disabled={pending} type="submit">
        {pending ? "Guardando..." : active ? "Desactivar" : "Activar"}
      </button>
      {state.error || state.success ? (
        <span aria-live="polite" className={state.error ? "form-message error" : "form-message"}>
          {state.error ?? state.success}
        </span>
      ) : null}
    </form>
  );
}