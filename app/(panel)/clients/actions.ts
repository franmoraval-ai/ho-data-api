"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { generateAccessInvitation, sendAccessEmail } from "@/lib/access-invitation";
import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type CreateClientState = { error?: string };

export async function createClientCompany(
  _previousState: CreateClientState,
  formData: FormData
): Promise<CreateClientState> {
  const membership = await getCurrentMembership();
  if (!membership || !canManageClients(membership)) {
    return { error: "No tienes permiso para crear clientes." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const contactName = String(formData.get("contact_name") ?? "").trim();
  const contactEmail = String(formData.get("contact_email") ?? "").trim();
  const contactPhone = String(formData.get("contact_phone") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const templateId = String(formData.get("template_id") ?? "").trim();
  const inviteOwner = formData.get("invite_owner") === "on";
  if (name.length < 2 || name.length > 160) {
    return { error: "Ingresa un nombre de empresa válido." };
  }
  if (contactEmail.length > 254 || contactPhone.length > 40 || notes.length > 4000) {
    return { error: "Revisa la longitud de los datos ingresados." };
  }
  if (inviteOwner && (!contactName || !/^\S+@\S+\.\S+$/.test(contactEmail))) {
    return { error: "Para enviar el acceso, ingresa el nombre y correo del propietario." };
  }

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(templateId)) {
    return { error: "Selecciona una plantilla de industria válida." };
  }
  const productIds = [...new Set(formData.getAll("product_id").filter(
    (value): value is string => typeof value === "string" && uuidPattern.test(value)
  ))];
  const moduleIds = [...new Set(formData.getAll("module_id").filter(
    (value): value is string => typeof value === "string" && uuidPattern.test(value)
  ))];
  if (productIds.length !== formData.getAll("product_id").length || moduleIds.length !== formData.getAll("module_id").length) {
    return { error: "La configuración seleccionada no es válida." };
  }

  const supabase = await createClient();
  const result = await supabase.rpc("create_client_company_from_template", {
    target_name: name,
    target_contact_name: contactName || null,
    target_contact_email: contactEmail || null,
    target_contact_phone: contactPhone || null,
    target_notes: notes || null,
    target_template_id: templateId,
    target_product_ids: productIds,
    target_module_ids: moduleIds,
  });
  if (result.error || typeof result.data !== "string") {
    console.error("Client creation failed", {
      code: result.error?.code,
      message: result.error?.message,
    });
    return { error: "No fue posible crear el cliente." };
  }

  if (inviteOwner) {
    const requestHeaders = await headers();
    const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
    if (!host) redirect(`/clients/${result.data}?access=domain_error`);

    let invitation;
    try {
      invitation = await generateAccessInvitation({
        email: contactEmail,
        fullName: contactName,
        redirectTo: `${protocol}://${host}/auth/callback?flow=invite`,
      });
    } catch {
      redirect(`/clients/${result.data}?access=generation_error`);
    }
    if (!invitation.userId || !invitation.actionLink) {
      redirect(`/clients/${result.data}?access=generation_error`);
    }

    const ownerResult = await supabase.rpc("assign_initial_company_owner", {
      target_company_id: result.data,
      target_user_id: invitation.userId,
    });
    if (ownerResult.error) {
      if (invitation.createdUser) await invitation.admin.auth.admin.deleteUser(invitation.userId);
      redirect(`/clients/${result.data}?access=assignment_error`);
    }

    const delivery = await sendAccessEmail({
      actionLink: invitation.actionLink,
      email: invitation.normalizedEmail,
      isNewUser: invitation.createdUser,
    });
    if (delivery.error) {
      redirect(`/clients/${result.data}?access=email_error`);
    }
  }

  revalidatePath("/clients");
  redirect(`/clients/${result.data}${inviteOwner ? "?access=invited" : ""}`);
}
