"use client";

import { useActionState } from "react";

import { updateDashboardModuleStatus, type ModuleStatusState } from "./actions";

const initialState: ModuleStatusState = {};

export function ModuleStatusControl({ id, active }: { id: string; active: boolean }) {
  const [state, action, pending] = useActionState(updateDashboardModuleStatus, initialState);
  return (
    <form action={action} className="product-status-control">
      <input name="module_id" type="hidden" value={id} />
      <input name="active" type="hidden" value={String(!active)} />
      <button className="archive-toggle" disabled={pending} type="submit">{pending ? "Guardando..." : active ? "Desactivar" : "Activar"}</button>
      {state.error || state.success ? <span aria-live="polite" className={state.error ? "form-message error" : "form-message"}>{state.error ?? state.success}</span> : null}
    </form>
  );
}