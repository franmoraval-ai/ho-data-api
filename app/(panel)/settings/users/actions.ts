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
  const { data: invitation, error: invitationError } =
    await admin.auth.admin.inviteUserByEmail(normalizedEmail, {
      data: typeof fullName === "string" && fullName.trim()
        ? { full_name: fullName.trim() }
        : undefined,
      redirectTo: `${protocol}://${host}/auth/callback?flow=invite`,
    });

  let userId = invitation.user?.id ?? null;
  let createdUser = !invitationError && Boolean(userId);

  if (invitationError) {
    let page = 1;
    while (!userId) {
      const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (usersError) break;
      userId = usersPage.users.find((user) => user.email?.toLowerCase() === normalizedEmail)?.id ?? null;
      if (userId || usersPage.nextPage === null) break;
      page = usersPage.nextPage;
    }
    createdUser = false;
  }

  if (!userId) return { error: "No se pudo invitar o localizar ese usuario." };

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

  if (!createdUser) {
    const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(
      normalizedEmail,
      { redirectTo: `${protocol}://${host}/auth/callback?flow=invite` }
    );

    revalidatePath("/settings/users");
    if (recoveryError) {
      return {
        success: "Acceso configurado. El usuario puede usar «Olvidé mi contraseña» para establecer una nueva.",
      };
    }
    return { success: "Acceso configurado y correo para crear una nueva contraseña enviado." };
  }

  revalidatePath("/settings/users");
  return { success: "Invitación enviada y acceso configurado." };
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
