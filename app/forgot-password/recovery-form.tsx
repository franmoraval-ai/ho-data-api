"use client";

import { ArrowLeft, LoaderCircle, Mail, Send } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { requestPasswordRecovery, type RecoveryState } from "./actions";

const initialState: RecoveryState = {};

export function RecoveryForm() {
  const [state, action, pending] = useActionState(requestPasswordRecovery, initialState);
  return (
    <form action={action} className="login-form">
      <div className="field-group">
        <label htmlFor="recovery-email">Correo electrónico</label>
        <div className="input-shell"><Mail aria-hidden="true" size={18} /><input autoComplete="email" autoFocus id="recovery-email" name="email" placeholder="nombre@empresa.com" required type="email" /></div>
      </div>
      {state.error || state.success ? <p aria-live="polite" className={state.error ? "form-error" : "form-success"}>{state.error ?? state.success}</p> : null}
      <button className="primary-button" disabled={pending} type="submit">{pending ? <LoaderCircle aria-hidden="true" className="spin" size={18} /> : <Send aria-hidden="true" size={18} />}{pending ? "Enviando..." : "Enviar enlace"}</button>
      <Link className="auth-back-link" href="/login"><ArrowLeft aria-hidden="true" size={16} />Volver al inicio de sesión</Link>
    </form>
  );
}