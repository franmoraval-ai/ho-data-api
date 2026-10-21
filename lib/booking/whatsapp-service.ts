type Args = { companyId: string; contactId: string; conversationId: string; incomingText: string; phone: string; headers: Record<string, string>; supabaseUrl: string };
type Session = { step: string; service_id: string | null; resource_id: string | null; completed_appointment_id: string | null; data: Record<string, unknown> };
type Service = { id: string; name: string; duration_minutes: number; price: number | null };
type Resource = { id: string; name: string; location_id: string | null };

const menu = "¡Hola! 👋 Con gusto te ayudamos con tu cita.\n\n1. Reservar una cita\n2. Ver servicios disponibles\n\nPuedes escribir *menú* o *cancelar* en cualquier momento.";
const normalize = (value: string) => value.trim().toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const numbered = <T extends { name: string }>(items: T[]) => items.map((item, index) => `${index + 1}. ${item.name}`).join("\n");
const isBookingIntent = (value: string) => /\b(cita|citas|reservar|reservacion|agendar|agenda|turno|servicio|servicios|disponibilidad|horario)\b/.test(value);
const choice = <T,>(items: T[], input: string) => { const value = Number(input.match(/\d+/)?.[0]); return Number.isInteger(value) && value >= 1 ? items[value - 1] ?? null : null; };

export async function handleBookingWhatsAppIntake(args: Args) {
  const moduleResponse = await fetch(`${args.supabaseUrl}/rest/v1/dashboard_modules?slug=eq.reservaciones&active=eq.true&select=id&limit=1`, { headers: args.headers });
  if (!moduleResponse.ok) throw new Error("Booking module lookup failed");
  const moduleRows = await moduleResponse.json() as Array<{ id: string }>;
  if (!moduleRows[0]) return { handled: false, replyText: "" };
  const assignmentResponse = await fetch(`${args.supabaseUrl}/rest/v1/company_dashboard_modules?company_id=eq.${encodeURIComponent(args.companyId)}&dashboard_module_id=eq.${moduleRows[0].id}&enabled=eq.true&select=company_id&limit=1`, { headers: args.headers });
  if (!assignmentResponse.ok || !((await assignmentResponse.json()) as unknown[]).length) return { handled: false, replyText: "" };

  const [servicesResponse, resourcesResponse, sessionResponse] = await Promise.all([
    fetch(`${args.supabaseUrl}/rest/v1/business_services?company_id=eq.${args.companyId}&active=eq.true&booking_enabled=eq.true&duration_minutes=not.is.null&select=id,name,duration_minutes,price&order=position,name`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/booking_resources?company_id=eq.${args.companyId}&active=eq.true&select=id,name,location_id&order=name`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/booking_whatsapp_sessions?company_id=eq.${args.companyId}&conversation_id=eq.${args.conversationId}&select=step,service_id,resource_id,completed_appointment_id,data&limit=1`, { headers: args.headers }),
  ]);
  if (!servicesResponse.ok || !resourcesResponse.ok || !sessionResponse.ok) throw new Error("Booking intake lookup failed");
  const services = await servicesResponse.json() as Service[];
  const resources = await resourcesResponse.json() as Resource[];
  if (!services.length || !resources.length) return { handled: false, replyText: "" };
  let session: Session | null = ((await sessionResponse.json()) as Session[])[0] ?? null;
  const input = normalize(args.incomingText);

  if (session?.step === "complete" && (input === "cancelar" || input.includes("cancelar cita")) && session.completed_appointment_id) {
    const response = await fetch(`${args.supabaseUrl}/rest/v1/appointments?id=eq.${session.completed_appointment_id}&company_id=eq.${args.companyId}&status=in.(pending,confirmed)`, { method: "PATCH", headers: { ...args.headers, Prefer: "return=minimal" }, body: JSON.stringify({ status: "cancelled", updated_at: new Date().toISOString() }) });
    if (!response.ok) throw new Error("Booking cancellation failed");
    session = null;
    await save(args, { step: "menu", service_id: null, resource_id: null, completed_appointment_id: null, data: {} });
    return { handled: true, replyText: "Tu cita fue cancelada. Si deseas reservar nuevamente, responde *1*." };
  }
  if (!session) {
    if (!isBookingIntent(input)) return { handled: false, replyText: "" };
    await save(args, { step: "menu", service_id: null, resource_id: null, completed_appointment_id: null, data: {} });
    return { handled: true, replyText: menu };
  }
  if (session.step === "complete" && !isBookingIntent(input) && input !== "menu" && input !== "inicio" && input !== "volver") {
    return { handled: false, replyText: "" };
  }
  if (input === "menu" || input === "inicio" || input === "volver") {
    await save(args, { step: "menu", service_id: null, resource_id: null, completed_appointment_id: null, data: {} });
    return { handled: true, replyText: menu };
  }
  if (input === "cancelar") {
    await save(args, { step: "menu", service_id: null, resource_id: null, completed_appointment_id: null, data: {} });
    return { handled: true, replyText: `Proceso cancelado.\n\n${menu}` };
  }
  if (session.step === "menu") {
    if (input !== "1" && input !== "2" && !input.includes("cita") && !input.includes("reserv")) return { handled: true, replyText: menu };
    await save(args, { ...session, step: "service", data: {} });
    return { handled: true, replyText: `Estos son nuestros servicios disponibles:\n\n${numbered(services)}\n\nResponde con el número del servicio.` };
  }
  if (session.step === "service") {
    const service = choice(services, input);
    if (!service) return { handled: true, replyText: `No pude identificar el servicio.\n\n${numbered(services)}\n\nResponde con un número.` };
    await save(args, { ...session, step: "resource", service_id: service.id, data: { service_name: service.name, duration_minutes: service.duration_minutes } });
    return { handled: true, replyText: `Elegiste *${service.name}*. ¿Con quién o dónde deseas reservar?\n\n${numbered(resources)}\n\nResponde con el número.` };
  }
  if (session.step === "resource") {
    const resource = choice(resources, input);
    if (!resource) return { handled: true, replyText: `Selecciona una opción válida:\n\n${numbered(resources)}` };
    await save(args, { ...session, step: "date", resource_id: resource.id, data: { ...session.data, resource_name: resource.name, location_id: resource.location_id } });
    return { handled: true, replyText: "¿Qué fecha prefieres? Escríbela en formato *AAAA-MM-DD*, por ejemplo 2026-10-20." };
  }
  if (session.step === "date") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || !session.resource_id || !session.service_id) return { handled: true, replyText: "Escribe una fecha válida en formato *AAAA-MM-DD*." };
    const duration = Number(session.data.duration_minutes);
    const slots = await getSlots(args, session.resource_id, input, duration);
    if (!slots.length) return { handled: true, replyText: "No encontramos horarios disponibles ese día. Prueba con otra fecha en formato *AAAA-MM-DD*." };
    await save(args, { ...session, step: "time", data: { ...session.data, date: input, slots } });
    return { handled: true, replyText: `Horarios disponibles para ${input}:\n\n${slots.map((slot, index) => `${index + 1}. ${String(slot).slice(11, 16)}`).join("\n")}\n\nResponde con el número del horario.` };
  }
  if (session.step === "time") {
    const slots = Array.isArray(session.data.slots) ? session.data.slots.filter((item): item is string => typeof item === "string") : [];
    const start = choice(slots.map((value) => ({ name: value, value })), input)?.value;
    if (!start) return { handled: true, replyText: "Selecciona uno de los horarios numerados." };
    await save(args, { ...session, step: "name", data: { ...session.data, starts_at: start } });
    return { handled: true, replyText: "Perfecto. ¿A nombre de quién reservamos la cita?" };
  }
  if (session.step === "name") {
    if (args.incomingText.trim().length < 2) return { handled: true, replyText: "Por favor indícanos el nombre para la reservación." };
    const data: Record<string, unknown> = { ...session.data, customer_name: args.incomingText.trim() };
    await save(args, { ...session, step: "confirm", data });
    return { handled: true, replyText: `Confirma tu cita:\n\nServicio: *${data.service_name}*\nRecurso: *${data.resource_name}*\nFecha: *${String(data.starts_at).slice(0, 10)}*\nHora: *${String(data.starts_at).slice(11, 16)}*\nNombre: *${data.customer_name}*\n\nResponde *Sí* para confirmar o *cancelar* para salir.` };
  }
  if (session.step === "confirm") {
    if (!["si", "sí", "confirmar", "confirmo"].includes(args.incomingText.trim().toLocaleLowerCase("es"))) return { handled: true, replyText: "Responde *Sí* para confirmar o *cancelar* para salir." };
    const duration = Number(session.data.duration_minutes);
    const start = new Date(String(session.data.starts_at));
    const appointmentResponse = await fetch(`${args.supabaseUrl}/rest/v1/appointments`, { method: "POST", headers: { ...args.headers, Prefer: "return=representation" }, body: JSON.stringify({ company_id: args.companyId, contact_id: args.contactId, service_id: session.service_id, resource_id: session.resource_id, location_id: session.data.location_id ?? null, customer_name: session.data.customer_name, customer_phone: args.phone, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + duration * 60000).toISOString(), status: "confirmed", source: "whatsapp" }) });
    if (!appointmentResponse.ok) return { handled: true, replyText: (await appointmentResponse.text()).includes("appointment_conflict") ? "Ese horario acaba de ocuparse. Escribe *menú* para elegir otro." : "No pudimos confirmar la cita. Escribe *menú* para intentarlo nuevamente." };
    const appointment = (await appointmentResponse.json() as Array<{ id: string }>)[0];
    await save(args, { ...session, step: "complete", completed_appointment_id: appointment.id });
    return { handled: true, replyText: `¡Tu cita quedó confirmada! ✅\n\n${session.data.service_name}\n${String(session.data.starts_at).slice(0, 10)} a las ${String(session.data.starts_at).slice(11, 16)}\n\nSi necesitas cancelarla, escribe *cancelar cita*.` };
  }
  return { handled: true, replyText: menu };
}

async function save(args: Args, session: Session) {
  const response = await fetch(`${args.supabaseUrl}/rest/v1/booking_whatsapp_sessions?on_conflict=company_id,conversation_id`, { method: "POST", headers: { ...args.headers, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ company_id: args.companyId, conversation_id: args.conversationId, contact_id: args.contactId, ...session, updated_at: new Date().toISOString() }) });
  if (!response.ok) throw new Error("Booking session save failed");
}

async function getSlots(args: Args, resourceId: string, date: string, duration: number) {
  const selected = new Date(`${date}T12:00:00-06:00`);
  if (Number.isNaN(selected.getTime()) || selected.getTime() < Date.now() - 86400000 || selected.getTime() > Date.now() + 60 * 86400000) return [];
  const weekday = selected.getUTCDay();
  const [rulesResponse, appointmentsResponse, blackoutsResponse] = await Promise.all([
    fetch(`${args.supabaseUrl}/rest/v1/booking_availability_rules?company_id=eq.${args.companyId}&resource_id=eq.${resourceId}&weekday=eq.${weekday}&active=eq.true&select=starts_at,ends_at`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/appointments?company_id=eq.${args.companyId}&resource_id=eq.${resourceId}&status=in.(pending,confirmed)&starts_at=gte.${date}T00:00:00-06:00&starts_at=lt.${date}T23:59:59-06:00&select=starts_at,ends_at`, { headers: args.headers }),
    fetch(`${args.supabaseUrl}/rest/v1/booking_blackouts?company_id=eq.${args.companyId}&or=(resource_id.is.null,resource_id.eq.${resourceId})&starts_at=lt.${date}T23:59:59-06:00&ends_at=gt.${date}T00:00:00-06:00&select=starts_at,ends_at`, { headers: args.headers }),
  ]);
  if (!rulesResponse.ok || !appointmentsResponse.ok || !blackoutsResponse.ok) throw new Error("Booking availability lookup failed");
  const busy = [...await appointmentsResponse.json() as Array<{ starts_at: string; ends_at: string }>, ...await blackoutsResponse.json() as Array<{ starts_at: string; ends_at: string }>];
  const slots: string[] = [];
  for (const rule of await rulesResponse.json() as Array<{ starts_at: string; ends_at: string }>) {
    let cursor = new Date(`${date}T${rule.starts_at.slice(0, 8)}-06:00`);
    const limit = new Date(`${date}T${rule.ends_at.slice(0, 8)}-06:00`);
    while (cursor.getTime() + duration * 60000 <= limit.getTime()) {
      const end = new Date(cursor.getTime() + duration * 60000);
      if (cursor.getTime() > Date.now() && !busy.some((item) => new Date(item.starts_at) < end && new Date(item.ends_at) > cursor)) slots.push(cursor.toISOString());
      cursor = new Date(cursor.getTime() + 30 * 60000);
    }
  }
  return slots.slice(0, 12);
}
