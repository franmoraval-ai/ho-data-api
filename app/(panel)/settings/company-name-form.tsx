"use client";

import { Save } from "lucide-react";
import { useActionState } from "react";

import { updateCompanyName, type CompanyNameState } from "./actions";

const initialState: CompanyNameState = {};

export function CompanyNameForm({ currentName }: { currentName: string }) {
  const [state, action, pending] = useActionState(updateCompanyName, initialState);

  return (
    <form action={action} className="company-name-form">
      <input
        aria-label="Nombre de la empresa"
        defaultValue={currentName}
        maxLength={120}
        minLength={2}
        name="company_name"
        required
        type="text"
      />
      <button disabled={pending} type="submit">
        <Save aria-hidden="true" size={14} />
        {pending ? "Guardando..." : "Guardar"}
      </button>
      {state.error || state.success ? (
        <span className={state.error ? "form-message error" : "form-message"}>
          {state.error ?? state.success}
        </span>
      ) : null}
    </form>
  );
}
