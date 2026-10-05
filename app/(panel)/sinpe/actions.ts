"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SinpeRequestActionState = { error?: string; success?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function createSinpePaymentRequest(
  _previousState: SinpeRequestActionState,
  formData: FormData
): Promise<SinpeRequestActionState> {
  const membership = await getCurrentMembership();
  if (!membership || membership.role === "viewer") {
    return { error: "No tienes permiso para crear solicitudes de pago." };
  }

  const accountId = String(formData.get("account_id") ?? "");
  const amountText = String(formData.get("amount") ?? "").trim().replace(",", ".");
  const payerName = String(formData.get("payer_name") ?? "").trim();
  const payerPhone = String(formData.get("payer_phone") ?? "").trim();
  const amount = Number(amountText);

  if (!UUID_PATTERN.test(accountId)) return { error: "Selecciona una cuenta SINPE." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9999999999999999) {
    return { error: "Escribe un monto válido." };
  }
  if (payerName.length > 500 || payerPhone.length > 50) {
    return { error: "Los datos del pagador son demasiado largos." };
  }

  const supabase = await createClient();
  const { data: account } = await supabase
    .from("sinpe_payment_accounts")
    .select("id")
    .eq("id", accountId)
    .eq("company_id", membership.companyId)
    .eq("active", true)
    .maybeSingle();
  if (!account) return { error: "La cuenta SINPE no está disponible." };

  const reference = `SINPE-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
  const { error } = await supabase.from("sinpe_payment_requests").insert({
    company_id: membership.companyId,
    account_id: accountId,
    reference,
    amount: amount.toFixed(2),
    payer_name: payerName || null,
    payer_phone: payerPhone || null,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  if (error) return { error: "No fue posible crear la solicitud." };

  revalidatePath("/sinpe");
  return { success: `Solicitud creada. Usa ${reference} en el detalle del SINPE.` };
}

export async function cancelSinpePaymentRequest(formData: FormData) {
  const membership = await getCurrentMembership();
  if (!membership || membership.role === "viewer") return;

  const requestId = String(formData.get("request_id") ?? "");
  if (!UUID_PATTERN.test(requestId)) return;

  const supabase = await createClient();
  await supabase
    .from("sinpe_payment_requests")
    .update({ status: "cancelled" })
    .eq("id", requestId)
    .eq("company_id", membership.companyId)
    .eq("status", "pending");
  revalidatePath("/sinpe");
}