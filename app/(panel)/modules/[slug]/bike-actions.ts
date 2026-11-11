"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { getMetaIntegrationAccessToken } from "@/lib/meta/integration-token";
import { createClient } from "@/lib/supabase/server";

export type BikeActionState = { error?: string; success?: string };
const statuses = ["received", "in_progress", "ready", "delivered", "cancelled"] as const;
const categories = ["road", "mtb", "gravel", "urban", "other"] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bikeStatusNotifications = {
  in_progress: "Ya estamos revisando y trabajando tu bicicleta.",
  ready: "Tu bicicleta ya está lista para retiro.",
  delivered: "Registramos la entrega de tu bicicleta. ¡Gracias por confiar en nosotros!",
} as const;
type BikeOutboundContext = {
  customerName: string | null;
  customerPhone: string;
  bikeLabel: string;
  phoneNumberId: string;
  wabaId: string;
};

async function logBikeOutboundEvent(args: {
  db: Awaited<ReturnType<typeof createClient>>;
  companyId: string;
  actorId: string | null;
  orderId: string;
  action: string;
  details: Record<string, unknown>;
}) {
  try {
    await args.db.from("audit_events").insert({
      company_id: args.companyId,
      actor_id: args.actorId,
      action: args.action,
      resource_type: "bike_work_order",
      resource_id: args.orderId,
      details: args.details,
    });
  } catch {
    // Auditing should never block the workshop operation.
  }
}

async function sendWhatsAppJson(args: {
  phoneNumberId: string;
  token: string;
  payload: Record<string, unknown>;
}) {
  let attempts = 0;
  let status = 0;
  while (attempts < 2) {
    attempts += 1;
    const response = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${args.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${args.token}`,
      },
      body: JSON.stringify(args.payload),
    });
    status = response.status;
    if (response.ok) return { ok: true as const, attempts, status };
    if (status < 500) break;
  }
  return { ok: false as const, attempts, status, errorCode: `meta_status_${status}` };
}

async function uploadWhatsAppMedia(args: {
  phoneNumberId: string;
  token: string;
  file: File;
}) {
  let attempts = 0;
  let status = 0;
  while (attempts < 2) {
    attempts += 1;
    const mediaPayload = new FormData();
    mediaPayload.set("messaging_product", "whatsapp");
    mediaPayload.set("type", args.file.type || "image/jpeg");
    mediaPayload.set(
      "file",
      new Blob([await args.file.arrayBuffer()], { type: args.file.type || "application/octet-stream" }),
      args.file.name || `hallazgo-${Date.now()}.jpg`
    );

    const response = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION ?? "v26.0"}/${args.phoneNumberId}/media`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.token}`,
      },
      body: mediaPayload,
    });
    status = response.status;
    if (response.ok) {
      const payload = await response.json() as { id?: string };
      if (payload.id) return { ok: true as const, attempts, status, mediaId: payload.id };
      return { ok: false as const, attempts, status, errorCode: "media_upload_unconfirmed" };
    }
    if (status < 500) break;
  }
  return { ok: false as const, attempts, status, errorCode: `meta_media_status_${status}` };
}

async function authorizeBike(adminOnly = false) {
  const member = await getCurrentMembership();
  if (!member || member.isInternal ||
    !(adminOnly ? ["owner","admin"].includes(member.role) : ["owner","admin","manager"].includes(member.role)) ||
    !(await hasCompanyDashboardModule(member.companyId, "bike"))) return null;
  return member;
}

function value(form: FormData, key: string, max = 160) {
  const entry = form.get(key);
  if (typeof entry !== "string" || entry.length > max) return null;
  return entry.trim() || null;
}

function uuid(form: FormData, key: string) {
  const entry = value(form, key, 36);
  return entry && uuidPattern.test(entry) ? entry : null;
}

function validDate(date: string | null) {
  if (!date) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T12:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function revalidate() { revalidatePath("/modules/bike"); }

async function getBikeOutboundContext(db: Awaited<ReturnType<typeof createClient>>, companyId: string, orderId: string): Promise<BikeOutboundContext | null> {
  const { data: order } = await db.from("bike_work_orders").select("id,bicycle_id")
    .eq("company_id", companyId).eq("id", orderId).maybeSingle();
  if (!order) return null;

  const [{ data: bicycle }, { data: settings }] = await Promise.all([
    db.from("bike_bicycles").select("customer_id,brand,model").eq("company_id", companyId).eq("id", order.bicycle_id).maybeSingle(),
    db.from("bike_reminder_settings").select("whatsapp_number_id").eq("company_id", companyId).maybeSingle(),
  ]);
  if (!bicycle) return null;

  const { data: customer } = await db.from("bike_customers").select("phone,full_name")
    .eq("company_id", companyId).eq("id", bicycle.customer_id).maybeSingle();
  if (!customer?.phone) return null;

  let number: { phone_number_id: string | null; waba_id: string | null; active: boolean; mode: string } | null = null;
  if (settings?.whatsapp_number_id) {
    const selected = await db.from("whatsapp_numbers").select("phone_number_id,waba_id,active,mode")
      .eq("company_id", companyId).eq("id", settings.whatsapp_number_id).maybeSingle();
    number = selected.data ?? null;
  }
  if (!number) {
    const fallback = await db.from("whatsapp_numbers").select("phone_number_id,waba_id,active,mode")
      .eq("company_id", companyId).eq("mode", "commercial").eq("active", true).order("created_at").limit(1).maybeSingle();
    number = fallback.data ?? null;
  }
  if (!number?.active || number.mode !== "commercial" || !number.waba_id || !number.phone_number_id) return null;

  return {
    customerName: customer.full_name,
    customerPhone: customer.phone,
    bikeLabel: `${bicycle.brand} ${bicycle.model}`.trim(),
    phoneNumberId: number.phone_number_id,
    wabaId: number.waba_id,
  };
}

async function getBikeMetaToken(companyId: string, wabaId: string) {
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  if (!supabaseUrl || !supabaseKey || !encryptionKey) {
    return { token: null, errorCode: "integration_not_configured" as const };
  }

  const token = await getMetaIntegrationAccessToken({
    companyId,
    wabaId,
    encryptionKey,
    supabaseUrl,
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
  });
  if (!token) return { token: null, errorCode: "integration_token_unavailable" as const };
  return { token, errorCode: null };
}

async function sendBikeStatusUpdate(args: {
  companyId: string;
  orderId: string;
  actorId: string;
  status: typeof statuses[number];
}) {
  if (!(args.status in bikeStatusNotifications)) return { sent: false, attempted: false as const };

  const db = await createClient();
  const outbound = await getBikeOutboundContext(db, args.companyId, args.orderId);
  if (!outbound) return { sent: false, attempted: false as const };

  const tokenResult = await getBikeMetaToken(args.companyId, outbound.wabaId);
  if (!tokenResult.token) {
    await logBikeOutboundEvent({
      db,
      companyId: args.companyId,
      actorId: args.actorId,
      orderId: args.orderId,
      action: "bike.whatsapp_status_update_failed",
      details: { status: args.status, error_code: tokenResult.errorCode },
    });
    return { sent: false, attempted: true as const, errorCode: tokenResult.errorCode };
  }

  const greeting = outbound.customerName ? `Hola ${outbound.customerName},` : "Hola,";
  const text = `${greeting} ${bikeStatusNotifications[args.status as keyof typeof bikeStatusNotifications]} Estado: ${args.status}. Bicicleta: ${outbound.bikeLabel}.`;

  const sendResult = await sendWhatsAppJson({
    phoneNumberId: outbound.phoneNumberId,
    token: tokenResult.token,
    payload: {
      messaging_product: "whatsapp",
      to: outbound.customerPhone,
      type: "text",
      text: { body: text },
    },
  });
  if (!sendResult.ok) {
    await logBikeOutboundEvent({
      db,
      companyId: args.companyId,
      actorId: args.actorId,
      orderId: args.orderId,
      action: "bike.whatsapp_status_update_failed",
      details: {
        status: args.status,
        error_code: sendResult.errorCode,
        attempts: sendResult.attempts,
        response_status: sendResult.status,
      },
    });
    return { sent: false, attempted: true as const, errorCode: sendResult.errorCode };
  }

  await logBikeOutboundEvent({
    db,
    companyId: args.companyId,
    actorId: args.actorId,
    orderId: args.orderId,
    action: "bike.whatsapp_status_update_sent",
    details: {
      status: args.status,
      attempts: sendResult.attempts,
      response_status: sendResult.status,
    },
  });

  return { sent: true as const, attempted: true as const };
}

export async function sendBikeFindingPhoto(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  const orderId = uuid(form, "order_id");
  if (!member || !orderId) return { error: "No tienes permiso para enviar hallazgos o la orden es inválida." };

  const findingPhoto = form.get("finding_photo");
  const findingNote = value(form, "finding_note", 500);
  if (!(findingPhoto instanceof File) || findingPhoto.size <= 0) {
    return { error: "Adjunta una foto del hallazgo para enviarla al cliente." };
  }
  if (!findingPhoto.type.startsWith("image/")) {
    return { error: "Solo se permiten imágenes para reportar hallazgos." };
  }
  if (findingPhoto.size > 5 * 1024 * 1024) {
    return { error: "La foto supera 5 MB. Reduce el tamaño e inténtalo de nuevo." };
  }

  const db = await createClient();
  const outbound = await getBikeOutboundContext(db, member.companyId, orderId);
  if (!outbound) {
    return { error: "No pudimos enviar el hallazgo: verifica teléfono del cliente y número comercial activo del taller." };
  }

  const tokenResult = await getBikeMetaToken(member.companyId, outbound.wabaId);
  if (!tokenResult.token) {
    await logBikeOutboundEvent({
      db,
      companyId: member.companyId,
      actorId: member.userId,
      orderId,
      action: "bike.whatsapp_finding_photo_failed",
      details: { error_code: tokenResult.errorCode },
    });
    return { error: "No pudimos enviar la foto por WhatsApp en este momento. Verifica la integración Meta." };
  }

  const mediaUpload = await uploadWhatsAppMedia({
    phoneNumberId: outbound.phoneNumberId,
    token: tokenResult.token,
    file: findingPhoto,
  });
  if (!mediaUpload.ok || !mediaUpload.mediaId) {
    await logBikeOutboundEvent({
      db,
      companyId: member.companyId,
      actorId: member.userId,
      orderId,
      action: "bike.whatsapp_finding_photo_failed",
      details: {
        error_code: mediaUpload.errorCode,
        upload_attempts: mediaUpload.attempts,
        upload_status: mediaUpload.status,
      },
    });
    return { error: "No pudimos subir la foto a WhatsApp. Inténtalo nuevamente." };
  }

  const greeting = outbound.customerName ? `Hola ${outbound.customerName},` : "Hola,";
  const caption = `${greeting} te compartimos un hallazgo de tu bicicleta ${outbound.bikeLabel}.${findingNote ? ` Detalle: ${findingNote}` : ""}`.slice(0, 1024);

  const sendResult = await sendWhatsAppJson({
    phoneNumberId: outbound.phoneNumberId,
    token: tokenResult.token,
    payload: {
      messaging_product: "whatsapp",
      to: outbound.customerPhone,
      type: "image",
      image: {
        id: mediaUpload.mediaId,
        caption,
      },
    },
  });
  if (!sendResult.ok) {
    await logBikeOutboundEvent({
      db,
      companyId: member.companyId,
      actorId: member.userId,
      orderId,
      action: "bike.whatsapp_finding_photo_failed",
      details: {
        error_code: sendResult.errorCode,
        upload_attempts: mediaUpload.attempts,
        send_attempts: sendResult.attempts,
        send_status: sendResult.status,
      },
    });
    return { error: "La foto se cargó, pero no pudimos entregarla al cliente por WhatsApp." };
  }

  await logBikeOutboundEvent({
    db,
    companyId: member.companyId,
    actorId: member.userId,
    orderId,
    action: "bike.whatsapp_finding_photo_sent",
    details: {
      upload_attempts: mediaUpload.attempts,
      send_attempts: sendResult.attempts,
      note: findingNote,
    },
  });

  revalidate();
  return { success: "Foto de hallazgo enviada al cliente por WhatsApp." };
}

export async function createBikeCustomer(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  if (!member) return { error: "No tienes acceso para crear clientes del taller." };
  const fullName = value(form, "full_name");
  const rawPhone = value(form, "phone", 24);
  const phone = rawPhone ? rawPhone.replace(/[\s()+-]/g, "") : null;
  const email = value(form, "email", 254);
  const optIn = form.get("reminders_opt_in") === "on";
  if (!fullName || fullName.length < 2 || (phone && !/^\d{8,15}$/.test(phone)) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || (optIn && (!phone || !phone.startsWith("506")))) {
    return { error: "Revisa nombre, teléfono internacional (506XXXXXXXX) y correo. Los recordatorios requieren teléfono confirmado." };
  }
  const db = await createClient();
  const { error } = await db.from("bike_customers").insert({
    company_id: member.companyId, full_name: fullName, phone, email,
    notes: value(form, "notes", 1000), reminders_opt_in: optIn,
    reminders_consented_at: optIn ? new Date().toISOString() : null,
  });
  if (error) return { error: error.code === "23505" ? "Ya hay un cliente con ese número de teléfono." : "No se pudo crear el cliente." };
  revalidate();
  return { success: "Cliente creado. Ya podés registrar su bicicleta." };
}

export async function updateBikeCustomer(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  const customerId = uuid(form, "customer_id");
  if (!member || !customerId) return { error: "Cliente no autorizado o inválido." };
  const fullName = value(form, "full_name");
  const rawPhone = value(form, "phone", 24);
  const phone = rawPhone ? rawPhone.replace(/[\s()+-]/g, "") : null;
  const email = value(form, "email", 254);
  const optIn = form.get("reminders_opt_in") === "on";
  if (!fullName || fullName.length < 2 || (phone && !/^\d{8,15}$/.test(phone)) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || (optIn && (!phone || !phone.startsWith("506")))) {
    return { error: "Revisa nombre, teléfono, correo y consentimiento." };
  }
  const db = await createClient();
  const { data: existing } = await db.from("bike_customers").select("reminders_opt_in, reminders_consented_at")
    .eq("company_id", member.companyId).eq("id", customerId).maybeSingle();
  if (!existing) return { error: "Cliente no encontrado." };
  const { data, error } = await db.from("bike_customers").update({
    full_name: fullName, phone, email, notes: value(form, "notes", 1000),
    reminders_opt_in: optIn,
    reminders_consented_at: optIn ? (existing.reminders_opt_in ? existing.reminders_consented_at ?? new Date().toISOString() : new Date().toISOString()) : null,
    updated_at: new Date().toISOString(),
  }).eq("company_id", member.companyId).eq("id", customerId).select("id").maybeSingle();
  if (error || !data) return { error: error?.code === "23505" ? "Ese teléfono ya pertenece a otro cliente." : "No se pudo actualizar el cliente." };
  revalidate();
  return { success: "Datos y consentimiento actualizados." };
}

export async function createBikeBicycle(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  const customerId = uuid(form, "customer_id");
  const brand = value(form, "brand", 80);
  const model = value(form, "model", 100);
  const category = value(form, "category", 20) ?? "other";
  if (!member || !customerId || !brand || !model || !categories.includes(category as typeof categories[number])) {
    return { error: "Selecciona cliente, marca, modelo y tipo de bicicleta." };
  }
  const db = await createClient();
  const { data: customer } = await db.from("bike_customers").select("id")
    .eq("company_id", member.companyId).eq("id", customerId).maybeSingle();
  if (!customer) return { error: "El cliente no pertenece al taller." };
  const { error } = await db.from("bike_bicycles").insert({
    company_id: member.companyId, customer_id: customerId, brand, model, category,
    frame_serial: value(form, "frame_serial", 100), notes: value(form, "notes", 1000),
  });
  if (error) return { error: "No se pudo registrar la bicicleta." };
  revalidate();
  return { success: "Bicicleta registrada en el expediente." };
}

export async function createBikeWorkOrder(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  const bicycleId = uuid(form, "bicycle_id");
  const appointmentId = uuid(form, "appointment_id");
  const serviceId = uuid(form, "service_id");
  const description = value(form, "description", 2000);
  const nextDate = value(form, "next_maintenance_on", 10);
  if (!member || !bicycleId || !description || description.length < 3 ||
    !validDate(nextDate) || (nextDate && nextDate <= new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" }))) {
    return { error: "Revisa bicicleta, trabajo y fecha futura de revisión." };
  }
  const db = await createClient();
  const [{ data: bicycle }, { data: appointment }, { data: service }] = await Promise.all([
    db.from("bike_bicycles").select("id").eq("company_id", member.companyId).eq("id", bicycleId).maybeSingle(),
    appointmentId ? db.from("appointments").select("id").eq("company_id", member.companyId).eq("id", appointmentId).maybeSingle() : Promise.resolve({ data: null }),
    serviceId ? db.from("business_services").select("id").eq("company_id", member.companyId).eq("id", serviceId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!bicycle || (appointmentId && !appointment) || (serviceId && !service)) return { error: "Bicicleta, cita o servicio no pertenece a esta empresa." };
  const { error } = await db.from("bike_work_orders").insert({
    company_id: member.companyId, bicycle_id: bicycleId, appointment_id: appointmentId,
    service_id: serviceId, description, next_maintenance_on: nextDate,
    mechanic_notes: value(form, "mechanic_notes", 2000),
  });
  if (error) return { error: error.code === "23505" ? "Esa cita ya tiene una orden asociada." : "No se pudo abrir la orden." };
  revalidate();
  return { success: "Orden de trabajo creada." };
}

export async function updateBikeWorkOrder(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike();
  const orderId = uuid(form, "order_id");
  const status = value(form, "status", 30);
  const nextDate = value(form, "next_maintenance_on", 10);
  const priceString = value(form, "price_crc", 15);
  const price = priceString === null ? null : Number(priceString);
  if (!member || !orderId || !status || !statuses.includes(status as typeof statuses[number]) ||
     !validDate(nextDate) || (nextDate && nextDate <= new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" })) ||
     (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999999.99))) {
    return { error: "Revisa estado, precio y fecha del próximo mantenimiento." };
  }
  const db = await createClient();
  const { data: previous } = await db.from("bike_work_orders").select("status")
    .eq("company_id", member.companyId).eq("id", orderId).maybeSingle();
  if (!previous) return { error: "Orden no encontrada." };
  const { data, error } = await db.from("bike_work_orders").update({
    status, mechanic_notes: value(form, "mechanic_notes", 2000),
    price_crc: price, next_maintenance_on: nextDate,
    delivered_at: status === "delivered" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }).eq("company_id", member.companyId).eq("id", orderId).select("id").maybeSingle();
  if (error || !data) return { error: "No se pudo actualizar la orden." };

  let notificationSummary = "";
  if (previous.status !== status) {
    const notification = await sendBikeStatusUpdate({
      companyId: member.companyId,
      orderId,
      actorId: member.userId,
      status: status as typeof statuses[number],
    });
    if (notification.sent) {
      notificationSummary = " También enviamos una actualización por WhatsApp al cliente.";
    } else if (notification.attempted) {
      notificationSummary = " Orden actualizada; no pudimos enviar el aviso de WhatsApp en este momento.";
    }
  }

  revalidate();
  const baseSuccess = status === "delivered" && nextDate ? "Trabajo entregado y recordatorio programado." : "Orden actualizada.";
  return { success: `${baseSuccess}${notificationSummary}` };
}

export async function configureBikeReminders(_state: BikeActionState, form: FormData): Promise<BikeActionState> {
  const member = await authorizeBike(true);
  if (!member) return { error: "Solo el dueño o administrador puede configurar envíos." };
  const enabled = form.get("enabled") === "on";
  const numberId = uuid(form, "whatsapp_number_id");
  const templateName = value(form, "template_name", 512);
  const languageCode = value(form, "language_code", 8) ?? "es";
  if ((enabled && (!numberId || !templateName)) ||
      (templateName && !/^[a-z0-9_]{1,512}$/.test(templateName)) ||
      !/^[a-z]{2}(_[A-Z]{2})?$/.test(languageCode)) {
    return { error: "Para activar los envíos debes elegir un número y una plantilla Meta aprobada." };
  }
  const db = await createClient();
  if (numberId) {
    const { data: number } = await db.from("whatsapp_numbers").select("id")
      .eq("id", numberId).eq("company_id", member.companyId).eq("active", true).eq("mode", "commercial").maybeSingle();
    if (!number) return { error: "El número de WhatsApp no pertenece a esta empresa." };
  }
  const { error } = await db.from("bike_reminder_settings").upsert({
    company_id: member.companyId, enabled, whatsapp_number_id: numberId,
    template_name: templateName, language_code: languageCode,
    updated_at: new Date().toISOString(),
  }, { onConflict: "company_id" });
  if (error) return { error: "No se pudo guardar la configuración de recordatorios." };
  revalidate();
  return { success: enabled ? "Recordatorios habilitados. Verificá que el cron esté programado y la plantilla aprobada." : "Envíos automáticos desactivados." };
}
