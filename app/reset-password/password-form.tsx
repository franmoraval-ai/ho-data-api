"use client";

import { ArrowLeft, LoaderCircle, LockKeyhole, Save } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function PasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const isInvitation = searchParams.get("flow") === "invite";

  useEffect(() => {
    const supabase = createClient();
    const code = searchParams.get("code");

    async function initializeRecovery() {
      const hash = new URLSearchParams(globalThis.location.hash.slice(1));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) {
          setError("El enlace expiró o ya fue utilizado.");
          return;
        }
        globalThis.history.replaceState(null, "", "/reset-password");
      } else if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          setError("El enlace expiró o ya fue utilizado.");
          return;
        }
        router.replace("/reset-password");
      }

      const { data } = await supabase.auth.getSession();
      if (data.session) setReady(true);
      else setError("El enlace expiró o ya fue utilizado.");
    }

    void initializeRecovery();
  }, [router, searchParams]);

  async function submitPassword(formData: FormData) {
    const password = formData.get("password");
    const confirmation = formData.get("confirmation");
    if (typeof password !== "string" || password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setPending(true);
    setError(undefined);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError("El enlace expiró o no se pudo actualizar la contraseña.");
      setPending(false);
      return;
    }
    await supabase.auth.signOut();
    router.replace(isInvitation ? "/login?invite=success" : "/login?reset=success");
  }

  return (
    <form action={submitPassword} className="login-form">
      <div className="field-group"><label htmlFor="new-password">Nueva contraseña</label><div className="input-shell"><LockKeyhole aria-hidden="true" size={18} /><input autoComplete="new-password" autoFocus id="new-password" minLength={8} name="password" required type="password" /></div></div>
      <div className="field-group"><label htmlFor="confirmation">Confirmar contraseña</label><div className="input-shell"><LockKeyhole aria-hidden="true" size={18} /><input autoComplete="new-password" id="confirmation" minLength={8} name="confirmation" required type="password" /></div></div>
      {error ? <p aria-live="polite" className="form-error">{error}</p> : null}
      <button className="primary-button" disabled={pending || !ready} type="submit">{pending || !ready ? <LoaderCircle aria-hidden="true" className="spin" size={18} /> : <Save aria-hidden="true" size={18} />}{pending ? "Guardando..." : ready ? "Guardar contraseña" : "Validando enlace..."}</button>
      {error && !ready ? <Link className="auth-back-link" href="/forgot-password"><ArrowLeft aria-hidden="true" size={16} />Solicitar un enlace nuevo</Link> : null}
    </form>
  );
}