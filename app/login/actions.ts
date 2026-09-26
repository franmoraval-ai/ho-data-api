"use server";

import { redirect } from "next/navigation";

import { getMembershipForUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  error?: string;
};

export async function login(
  _previousState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const email = formData.get("email");
  const password = formData.get("password");

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return { error: "Ingresá tu correo y contraseña." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { error: "Correo o contraseña incorrectos." };
  }

  const membership = await getMembershipForUser(
    supabase,
    data.user.id,
    data.user.email ?? email.trim()
  );

  if (!membership) {
    await supabase.auth.signOut();
    return {
      error: "Tu usuario no tiene acceso activo a una empresa.",
    };
  }

  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
