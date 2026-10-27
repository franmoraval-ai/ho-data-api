import { createAdminClient } from "@/lib/supabase/admin";

export async function generateAccessInvitation({
  email,
  fullName,
  redirectTo,
}: {
  email: string;
  fullName?: string | null;
  redirectTo: string;
}) {
  const admin = createAdminClient();
  const normalizedEmail = email.trim().toLowerCase();
  const { data: invitation, error: invitationError } = await admin.auth.admin.generateLink({
    type: "invite",
    email: normalizedEmail,
    options: {
      data: fullName?.trim() ? { full_name: fullName.trim() } : undefined,
      redirectTo,
    },
  });

  let userId = invitation.user?.id ?? null;
  let actionLink = invitation.properties?.action_link ?? null;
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

    if (userId) {
      const { data: recovery } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: normalizedEmail,
        options: { redirectTo },
      });
      actionLink = recovery.properties?.action_link ?? null;
    }
  }

  return { actionLink, admin, createdUser, normalizedEmail, userId };
}

export async function sendAccessEmail({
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

  if (!apiKey || !fromEmail) return { error: "Brevo no está configurado para enviar correos de acceso." };

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: fromName, email: fromEmail },
      to: [{ email }],
      subject: isNewUser ? "Configura tu acceso a HO Data" : "Configura una nueva contraseña en HO Data",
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
