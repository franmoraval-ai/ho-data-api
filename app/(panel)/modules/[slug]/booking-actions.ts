"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageBookings } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type BookingActionState = { error?: string; success?: string };
const resourceTypes = ["professional", "station", "room", "vehicle", "equipment", "other"] as const;
const appointmentStatuses = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;

async function authorizeBookings() {
  const membership = await getCurrentMembership();
  if (!membership || membership.isInternal || !canManageBookings(membership.role)) return null;
  if (!(await hasCompanyDashboardModule(membership.companyId, "reservaciones"))) return null;
  return membership;
}

function text(value: FormDataEntryValue | null, maximum: number) {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean && clean.length <= maximum ? clean : null;
}

export async function createBookingResource(_state: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const membership = await authorizeBookings();
  if (!membership) return { error: "No tienes permiso para gestionar la agenda." };
  const name = text(formData.get("name"), 120);
  const resourceType = String(formData.get("resource_type") ?? "professional");
  const locationId = text(formData.get("location_id"), 36);
  if (!name || !resourceTypes.includes(resourceType as (typeof resourceTypes)[number])) return { error: "Revisa el nombre y tipo de recurso." };
  const supabase = await createClient();
  const { error } = await supabase.from("booking_resources").insert({ company_id: membership.companyId, location_id: locationId, name, resource_type: resourceType, description: text(formData.get("description"), 500) });
  if (error) return { error: error.code === "23505" ? "Ese recurso ya existe." : "No se pudo crear el recurso." };
  revalidatePath("/modules/reservations");
  return { success: "Recurso agregado a la agenda." };
}

export async function createAvailabilityRule(_state: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const membership = await authorizeBookings();
  if (!membership) return { error: "No tienes permiso para gestionar horarios." };
  const resourceId = text(formData.get("resource_id"), 36);
  const weekday = Number(formData.get("weekday"));
  const startsAt = String(formData.get("starts_at") ?? "");
  const endsAt = String(formData.get("ends_at") ?? "");
  if (!resourceId || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !/^\d{2}:\d{2}$/.test(startsAt) || !/^\d{2}:\d{2}$/.test(endsAt) || startsAt >= endsAt) return { error: "Revisa el recurso, día y horario." };
  const supabase = await createClient();
  const { error } = await supabase.from("booking_availability_rules").insert({ company_id: membership.companyId, resource_id: resourceId, weekday, starts_at: startsAt, ends_at: endsAt });
  if (error) return { error: error.code === "23505" ? "Ese horario ya está registrado." : "No se pudo guardar el horario." };
  revalidatePath("/modules/reservations");
  return { success: "Horario disponible agregado." };
}

export async function createBookingBlackout(_state: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const membership = await authorizeBookings();
  if (!membership) return { error: "No tienes permiso para bloquear horarios." };
  const resourceId = text(formData.get("resource_id"), 36);
  const localStart = String(formData.get("starts_at") ?? "");
  const localEnd = String(formData.get("ends_at") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localStart) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localEnd)) return { error: "Selecciona el inicio y final del bloqueo." };
  const start = new Date(`${localStart}:00-06:00`);
  const end = new Date(`${localEnd}:00-06:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) return { error: "El periodo de bloqueo no es válido." };
  const supabase = await createClient();
  const { error } = await supabase.from("booking_blackouts").insert({ company_id: membership.companyId, resource_id: resourceId, starts_at: start.toISOString(), ends_at: end.toISOString(), reason: text(formData.get("reason"), 300), created_by: membership.userId });
  if (error) return { error: "No se pudo bloquear ese horario." };
  revalidatePath("/modules/reservations");
  return { success: resourceId ? "Recurso bloqueado en ese periodo." : "Agenda completa bloqueada en ese periodo." };
}

export async function createAppointment(_state: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const membership = await authorizeBookings();
  if (!membership) return { error: "No tienes permiso para crear citas." };
  const customerName = text(formData.get("customer_name"), 160);
  const customerPhone = text(formData.get("customer_phone"), 40);
  const serviceId = text(formData.get("service_id"), 36);
  const resourceId = text(formData.get("resource_id"), 36);
  const localStart = String(formData.get("starts_at") ?? "");
  if (!customerName || !serviceId || !resourceId || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localStart)) return { error: "Completa cliente, servicio, recurso y fecha." };
  const supabase = await createClient();
  const [{ data: service }, { data: resource }] = await Promise.all([
    supabase.from("business_services").select("id, duration_minutes, booking_enabled").eq("id", serviceId).eq("company_id", membership.companyId).eq("active", true).maybeSingle(),
    supabase.from("booking_resources").select("id, location_id").eq("id", resourceId).eq("company_id", membership.companyId).eq("active", true).maybeSingle(),
  ]);
  if (!service?.booking_enabled || !service.duration_minutes || !resource) return { error: "El servicio o recurso no está disponible para citas." };
  const start = new Date(`${localStart}:00-06:00`);
  const end = new Date(start.getTime() + service.duration_minutes * 60_000);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) return { error: "Selecciona una fecha futura válida." };
  const localDate = new Date(`${localStart}:00`);
  const weekday = localDate.getDay();
  const localTime = localStart.slice(11) + ":00";
  const endLocalMinutes = Number(localStart.slice(11, 13)) * 60 + Number(localStart.slice(14, 16)) + service.duration_minutes;
  const endLocalTime = `${String(Math.floor(endLocalMinutes / 60)).padStart(2, "0")}:${String(endLocalMinutes % 60).padStart(2, "0")}:00`;
  const { data: availability } = await supabase.from("booking_availability_rules").select("id").eq("company_id", membership.companyId).eq("resource_id", resourceId).eq("weekday", weekday).eq("active", true).lte("starts_at", localTime).gte("ends_at", endLocalTime).limit(1);
  if (!availability?.length) return { error: "El horario está fuera de la disponibilidad del recurso." };
  const { error } = await supabase.from("appointments").insert({ company_id: membership.companyId, service_id: serviceId, resource_id: resourceId, location_id: resource.location_id, customer_name: customerName, customer_phone: customerPhone, starts_at: start.toISOString(), ends_at: end.toISOString(), source: "manual", created_by: membership.userId, notes: text(formData.get("notes"), 1000) });
  if (error) return { error: error.message.includes("appointment_conflict") ? "Ese horario ya no está disponible." : "No se pudo crear la cita." };
  revalidatePath("/modules/reservations");
  return { success: "Cita creada y pendiente de confirmación." };
}

export async function updateAppointmentStatus(_state: BookingActionState, formData: FormData): Promise<BookingActionState> {
  const membership = await authorizeBookings();
  if (!membership) return { error: "No tienes permiso para actualizar citas." };
  const appointmentId = formData.get("appointment_id");
  const status = formData.get("status");
  if (typeof appointmentId !== "string" || typeof status !== "string" || !appointmentStatuses.includes(status as (typeof appointmentStatuses)[number])) return { error: "Cita o estado inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").update({ status, updated_at: new Date().toISOString() }).eq("id", appointmentId).eq("company_id", membership.companyId).select("id").maybeSingle();
  if (error || !data) return { error: error?.message.includes("appointment_conflict") ? "El horario está ocupado." : "No se pudo actualizar la cita." };
  revalidatePath("/modules/reservations");
  return { success: "Estado actualizado." };
}
