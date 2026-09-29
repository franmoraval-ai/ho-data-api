"use server";

import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export type RecoveryState = { error?: string; success?: string };

export async function requestPasswordRecovery(
  _previousState: RecoveryState,
  formData: FormData
): Promise<RecoveryState> {
  const email = formData.get("email");
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    return { error: "Ingresa un correo válido." };
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  if (!host) return { error: "No se pudo determinar el dominio de retorno." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${protocol}://${host}/reset-password`,
  });

  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) {
    return {
      error: "Se alcanzó el límite temporal de correos. Usa el enlace más reciente o espera una hora.",
    };
  }
  if (error) return { error: "No se pudo enviar el correo. Intenta de nuevo." };
  return { success: "Si la cuenta existe, recibirás un enlace para cambiar la contraseña." };
}