"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { getCurrentMembership, roles, type Role } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type UserActionState = { error?: string; success?: string };

async function authorizeUserManagement() {
  const membership = await getCurrentMembership();
  if (!membership || !canManageUsers(membership.role)) return null;
  return membership;
}

async function sendAccessEmail({
  actionLink,
  email,
  isNewUser,
}: {
  actionLink: string;
  email: string;
  isNewUser: boolean;
}) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.BREVO_FROM_EMAIL;
  const fromName = process.env.BREVO_FROM_NAME ?? "HO Data";

  if (!apiKey || !fromEmail) {
    return { error: "Brevo no está configurado para enviar correos de acceso." };
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: fromName, email: fromEmail },
      to: [{ email }],
      subject: isNewUser
        ? "Configura tu acceso a HO Data"
        : "Configura una nueva contraseña en HO Data",
      textContent:
        `${isNewUser ? "Te invitaron a HO Data." : "Tu acceso a HO Data fue habilitado nuevamente."}\n\n` +
        `Abre este enlace para crear tu contraseña:\n${actionLink}\n\n` +
        "Si no esperabas este correo, puedes ignorarlo.",
    }),
  });

  if (!response.ok) {
    console.error("Brevo rechazó el correo de acceso", {
      status: response.status,
      recipientDomain: email.split("@")[1] ?? "unknown",
    });
    return { error: "Brevo no pudo entregar el correo de acceso." };
  }

  return { error: null };
}

export async function inviteCompanyUser(
  _previousState: UserActionState,
  formData: FormData
): Promise<UserActionState> {
  const membership = await authorizeUserManagement();
  if (!membership) return { error: "No tienes permiso para invitar usuarios." };

  const email = formData.get("email");
  const fullName = formData.get("full_name");
  const role = formData.get("role");
  if (
    typeof email !== "string" ||
    !/^\S+@\S+\.\S+$/.test(email.trim()) ||
    typeof role !== "string" ||
    !roles.includes(role as Role)
  ) {
    return { error: "Revisa correo y rol." };
  }
  if (role === "owner" && membership.role !== "owner") {
    return { error: "Solo un owner puede invitar otro owner." };
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: "La administración de Supabase no está configurada." };
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  if (!host) return { error: "No se pudo determinar el dominio de la invitación." };

  const normalizedEmail = email.trim().toLowerCase();
  const redirectTo = `${protocol}://${host}/auth/callback?flow=invite`;
  const { data: invitation, error: invitationError } =
    await admin.auth.admin.generateLink({
      type: "invite",
      email: normalizedEmail,
      options: {
        data: typeof fullName === "string" && fullName.trim()
          ? { full_name: fullName.trim() }
          : undefined,
        redirectTo,
      },
    });

  let userId = invitation.user?.id ?? null;
  let actionLink = invitation.properties?.action_link ?? null;
  let createdUser = !invitationError && Boolean(userId);

  if (invitationError) {
    let page = 1;
    while (!userId) {
      const { data: usersPage, error: usersError } =
        await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (usersError) break;
      userId = usersPage.users.find(
        (user) => user.email?.toLowerCase() === normalizedEmail
      )?.id ?? null;
      if (userId || usersPage.nextPage === null) break;
      page = usersPage.nextPage;
    }
    createdUser = false;

    if (userId) {
      const { data: recovery } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: normalizedEmail,
        options: { redirectTo },
      });
      actionLink = recovery.properties?.action_link ?? null;
    }
  }

  if (!userId || !actionLink) {
    return { error: "No se pudo generar el acceso para ese usuario." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_company_member", {
    target_company_id: membership.companyId,
    target_user_id: userId,
    target_role: role,
  });

  if (error) {
    if (createdUser) await admin.auth.admin.deleteUser(userId);
    return { error: "No se pudo asociar el usuario a la empresa." };
  }

  const delivery = await sendAccessEmail({
    actionLink,
    email: normalizedEmail,
    isNewUser: createdUser,
  });

  revalidatePath("/settings/users");
  if (delivery.error) {
    return {
      error: `El acceso quedó configurado, pero el correo no salió: ${delivery.error}`,
    };
  }

  return {
    success: createdUser
      ? "Invitación enviada por correo y acceso configurado."
      : "Acceso configurado y correo para crear una nueva contraseña enviado.",
  };
}

export async function updateCompanyUser(
  _previousState: UserActionState,
  formData: FormData
): Promise<UserActionState> {
  const membership = await authorizeUserManagement();
  if (!membership) return { error: "No tienes permiso para cambiar accesos." };

  const userId = formData.get("user_id");
  const role = formData.get("role");
  const active = formData.get("active") === "true";
  if (
    typeof userId !== "string" ||
    typeof role !== "string" ||
    !roles.includes(role as Role)
  ) {
    return { error: "Datos de usuario inválidos." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_company_member_access", {
    target_company_id: membership.companyId,
    target_user_id: userId,
    target_role: role,
    target_active: active,
  });

  if (error) {
    return { error: "No se pudo actualizar. Conserva al menos un owner activo." };
  }

  revalidatePath("/settings/users");
  return { success: "Acceso actualizado." };
}

export async function removeCompanyUser(
  _previousState: UserActionState,
  formData: FormData
): Promise<UserActionState> {
  const membership = await authorizeUserManagement();
  if (!membership) return { error: "No tienes permiso para eliminar usuarios." };

  const userId = formData.get("user_id");
  if (typeof userId !== "string" || !userId) {
    return { error: "Usuario inválido." };
  }
  if (userId === membership.userId) {
    return { error: "No puedes eliminar tu propio acceso." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_company_member", {
    target_company_id: membership.companyId,
    target_user_id: userId,
  });

  if (error) {
    if (error.message.includes("last_owner_required")) {
      return { error: "No puedes eliminar al último propietario activo." };
    }
    if (error.message.includes("owner_required")) {
      return { error: "Solo un propietario puede eliminar a otro propietario." };
    }
    if (error.message.includes("self_removal_not_allowed")) {
      return { error: "No puedes eliminar tu propio acceso." };
    }
    return { error: "No se pudo eliminar el usuario del equipo." };
  }

  revalidatePath("/settings/users");
  return { success: "Usuario eliminado del equipo." };
}
