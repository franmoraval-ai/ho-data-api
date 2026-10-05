"use server";

import { ImapFlow } from "imapflow";
import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { encryptSinpeCredential } from "@/lib/sinpe/credential-crypto";
import { createClient } from "@/lib/supabase/server";

export type SinpeMailboxActionState = { error?: string; success?: string };

const MANAGER_ROLES = new Set(["owner", "admin", "manager"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

async function verifyMailbox(config: {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
}) {
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.username, pass: config.password },
    logger: false,
  });
  await client.connect();
  await client.logout();
}

export async function saveSinpeMailbox(
  _previousState: SinpeMailboxActionState,
  formData: FormData
): Promise<SinpeMailboxActionState> {
  const membership = await getCurrentMembership();
  if (!membership || !MANAGER_ROLES.has(membership.role)) {
    return { error: "No tienes permiso para configurar el correo SINPE." };
  }

  const accountId = value(formData, "account_id");
  const emailAddress = value(formData, "email_address").toLowerCase();
  const host = value(formData, "imap_host").toLowerCase();
  const port = Number(value(formData, "imap_port"));
  const secure = value(formData, "imap_secure") !== "false";
  const username = value(formData, "username");
  const password = value(formData, "password");
  const bank = value(formData, "bank");
  const sinpePhone = value(formData, "sinpe_phone");

  if (!EMAIL_PATTERN.test(emailAddress) || !host || host.length > 253) {
    return { error: "Revisa el correo y el servidor IMAP." };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !username) {
    return { error: "El puerto o usuario IMAP no es válido." };
  }
  if (!bank || bank.length > 100 || !/^\+?[0-9 -]{8,20}$/.test(sinpePhone)) {
    return { error: "Indica el banco y un número SINPE válido." };
  }

  if (accountId) {
    if (!UUID_PATTERN.test(accountId)) return { error: "La cuenta SINPE no es válida." };
  }

  if (!password) {
    return { error: "Escribe la contraseña de aplicación del correo." };
  }

  const encryptionKey = process.env.SINPE_CREDENTIAL_ENCRYPTION_KEY;
  if (!encryptionKey) return { error: "El cifrado de credenciales no está configurado." };
  try {
    await verifyMailbox({ host, port, secure, username, password });
  } catch {
    return { error: "No fue posible iniciar sesión por IMAP. Revisa los datos y la contraseña de aplicación." };
  }

  const encrypted = encryptSinpeCredential(password, encryptionKey);
  const supabase = await createClient();
  const { error } = await supabase.rpc("upsert_sinpe_mailbox_integration", {
    target_company_id: membership.companyId,
    target_account_id: accountId || null,
    target_bank: bank,
    target_sinpe_phone: sinpePhone,
    target_email_address: emailAddress,
    target_imap_host: host,
    target_imap_port: port,
    target_imap_secure: secure,
    target_username: username,
    target_password_ciphertext: encrypted.ciphertext,
    target_password_iv: encrypted.iv,
    target_password_auth_tag: encrypted.authTag,
  });

  if (error) return { error: "No fue posible guardar la conexión del correo." };
  revalidatePath("/settings/sinpe");
  return { success: "Correo SINPE conectado y protegido." };
}

export async function setSinpeMailboxStatus(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership || !MANAGER_ROLES.has(membership.role)) return;

  const integrationId = value(formData, "integration_id");
  const active = value(formData, "active") === "true";
  if (!UUID_PATTERN.test(integrationId)) return;

  const supabase = await createClient();
  await supabase.rpc("set_sinpe_mailbox_integration_status", {
    target_company_id: membership.companyId,
    target_integration_id: integrationId,
    target_active: active,
  });
  revalidatePath("/settings/sinpe");
}