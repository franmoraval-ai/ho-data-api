"use client";

import { ArrowRight, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";

import { login, type LoginState } from "./actions";

const initialState: LoginState = {};
const rememberedEmailKey = "ho-data.remembered-email";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);
  const emailRef = useRef<HTMLInputElement>(null);
  const rememberRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const rememberedEmail = window.localStorage.getItem(rememberedEmailKey);
    if (!rememberedEmail || !emailRef.current || !rememberRef.current) return;
    emailRef.current.value = rememberedEmail;
    rememberRef.current.checked = true;
  }, []);

  function rememberEmail(formData: FormData) {
    const email = formData.get("email");
    if (formData.get("remember_email") === "on" && typeof email === "string") {
      window.localStorage.setItem(rememberedEmailKey, email.trim());
      return;
    }
    window.localStorage.removeItem(rememberedEmailKey);
  }

  return (
    <form
      action={formAction}
      className="login-form"
      onSubmit={(event) => rememberEmail(new FormData(event.currentTarget))}
    >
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
            ref={emailRef}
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

      <label className="remember-user-control">
        <input
          name="remember_email"
          onChange={(event) => {
            if (!event.currentTarget.checked) {
              window.localStorage.removeItem(rememberedEmailKey);
            }
          }}
          ref={rememberRef}
          type="checkbox"
        />
        <span aria-hidden="true" className="remember-user-checkbox" />
        <span>Recordar usuario</span>
      </label>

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
