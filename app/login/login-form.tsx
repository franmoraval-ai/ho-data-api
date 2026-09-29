"use client";

import { ArrowRight, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="login-form">
      <div className="field-group">
        <label htmlFor="email">Correo electrónico</label>
        <div className="input-shell">
          <Mail aria-hidden="true" size={18} />
          <input
            autoComplete="email"
            autoFocus
            id="email"
            name="email"
            placeholder="nombre@empresa.com"
            required
            type="email"
          />
        </div>
      </div>

      <div className="field-group">
        <div className="field-label-row">
          <label htmlFor="password">Contraseña</label>
          <Link href="/forgot-password">¿Olvidaste tu contraseña?</Link>
        </div>
        <div className="input-shell">
          <LockKeyhole aria-hidden="true" size={18} />
          <input
            autoComplete="current-password"
            id="password"
            minLength={6}
            name="password"
            placeholder="Tu contraseña"
            required
            type="password"
          />
        </div>
      </div>

      {state.error ? (
        <p aria-live="polite" className="form-error">
          {state.error}
        </p>
      ) : null}

      <button className="primary-button" disabled={pending} type="submit">
        {pending ? (
          <LoaderCircle aria-hidden="true" className="spin" size={18} />
        ) : (
          <ArrowRight aria-hidden="true" size={18} />
        )}
        {pending ? "Ingresando..." : "Ingresar"}
      </button>
    </form>
  );
}
