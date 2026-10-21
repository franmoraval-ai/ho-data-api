export type RecruitmentWhatsAppStep =
  | "menu"
  | "job_selection"
  | "first_name"
  | "last_name"
  | "identification"
  | "email"
  | "province"
  | "canton"
  | "district"
  | "transportation"
  | "driver_license"
  | "experience_summary"
  | "availability"
  | "confirmation"
  | "complete";

export type RecruitmentWhatsAppJob = {
  id: string;
  title: string;
  department?: string | null;
  location?: string | null;
  employment_type?: string | null;
  openings_count?: number | null;
  description?: string | null;
  requirements?: string | null;
  closes_at?: string | null;
};

export type RecruitmentWhatsAppSession = {
  step: RecruitmentWhatsAppStep;
  selected_job_id: string | null;
  application_id?: string | null;
  data: Record<string, string | null>;
};

export type RecruitmentWhatsAppTransition = {
  replyText: string;
  step: RecruitmentWhatsAppStep;
  selectedJobId: string | null;
  data: Record<string, string | null>;
  complete: boolean;
  handled: boolean;
};

export function getRecruitmentWhatsAppTransition({
  jobs,
  message,
  session,
  welcomeMessage,
}: {
  jobs: RecruitmentWhatsAppJob[];
  message: string;
  session: RecruitmentWhatsAppSession | null;
  welcomeMessage?: string | null;
}): RecruitmentWhatsAppTransition {
  const value = message.trim();
  const normalized = normalize(value);
  const current = session ?? { step: "menu" as const, selected_job_id: null, data: {} };

  if (!jobs.length) {
    return transition("", "menu", null, { ...current.data, route: "general" }, false, false);
  }

  if (session && (normalized === "cancelar" || normalized === "salir")) {
    return transition(
      "Proceso de postulación cancelado. Podés escribir *vacantes* cuando querás comenzar de nuevo.",
      "menu",
      null,
      { route: "general" }
    );
  }

  if (!session) {
    if (!isRecruitmentIntent(normalized)) {
      return transition("", "menu", null, {}, false, false);
    }
    return transition(jobListMessage(jobs), "job_selection", null, {});
  }

  if (isMainMenuCommand(normalized)) {
    return transition(dynamicMenuMessage(welcomeMessage), "menu", null, {});
  }

  if (current.data.route === "general") {
    return transition("", "menu", null, current.data, false, false);
  }

  if (current.step === "complete") {
    if (!isRecruitmentIntent(normalized)) {
      return transition("", "complete", current.selected_job_id, current.data, false, false);
    }
    return transition(
      "¡Tu postulación ya quedó registrada! ✅\n\nSi querés consultar otra oportunidad, escribí *menú principal*.",
      "complete",
      current.selected_job_id,
      current.data
    );
  }

  if (current.step === "menu") {
    if (isVacancyOption(normalized)) {
      return transition(jobListMessage(jobs), "job_selection", null, current.data);
    }
    if (isGeneralOption(normalized)) {
      return transition(
        "¡Claro que sí! 😊 Contame, ¿en qué podemos ayudarte?",
        "menu",
        null,
        { ...current.data, route: "general" }
      );
    }
    return transition("", "menu", null, { ...current.data, route: "general" }, false, false);
  }

  if (current.step === "job_selection") {
    const selectedJob = findJob(jobs, normalized);
    if (!selectedJob) {
      return transition(
        `No pude identificar esa vacante.\n\n${jobListMessage(jobs)}`,
        "job_selection",
        null,
        current.data
      );
    }
    return transition(
      selectedJobMessage(selectedJob),
      "first_name",
      selectedJob.id,
      current.data
    );
  }

  if (!value && current.step !== "last_name" && current.step !== "email") {
    return transition("Necesito una respuesta para continuar.", current.step, current.selected_job_id, current.data);
  }

  const data = { ...current.data };
  if (current.step === "first_name") {
    data.first_name = value;
    return transition(`¡Mucho gusto, ${value}! 😊 ¿Cuáles son tus apellidos?`, "last_name", current.selected_job_id, data);
  }
  if (current.step === "last_name") {
    data.last_name = optionalAnswer(value);
    return transition("Perfecto. Para identificar correctamente tu expediente, compartime tu número de identificación.", "identification", current.selected_job_id, data);
  }
  if (current.step === "identification") {
    data.identification = value;
    return transition("¿Cuál es tu correo electrónico? Si preferís no indicarlo, podés responder *omitir*.", "email", current.selected_job_id, data);
  }
  if (current.step === "email") {
    if (!isOptionalAnswer(value) && !isEmail(value)) {
      return transition("Parece que ese correo está incompleto. Revisalo o respondé *omitir* para continuar.", "email", current.selected_job_id, data);
    }
    data.email = optionalAnswer(value);
    return transition("¡Vamos muy bien! ¿En cuál provincia vivís?", "province", current.selected_job_id, data);
  }
  if (current.step === "province") {
    data.province = value;
    return transition("¿Y en cuál cantón?", "canton", current.selected_job_id, data);
  }
  if (current.step === "canton") {
    data.canton = value;
    return transition("¿Cuál es tu distrito?", "district", current.selected_job_id, data);
  }
  if (current.step === "district") {
    data.district = value;
    return transition("¿Contás con transporte propio o facilidad para trasladarte?", "transportation", current.selected_job_id, data);
  }
  if (current.step === "transportation") {
    data.transportation = value;
    return transition("¿Tenés licencia de conducir? Indicame el tipo o respondé *no*.", "driver_license", current.selected_job_id, data);
  }
  if (current.step === "driver_license") {
    data.driver_license = optionalAnswer(value);
    return transition("Contame brevemente sobre tu experiencia laboral. Puede ser en seguridad o en otras áreas.", "experience_summary", current.selected_job_id, data);
  }
  if (current.step === "experience_summary") {
    data.experience_summary = value;
    return transition("Ya casi terminamos 🙌 ¿Cuál es tu disponibilidad para iniciar?", "availability", current.selected_job_id, data);
  }

  if (current.step === "availability") {
    data.availability = value;
    return transition(applicationSummary(data), "confirmation", current.selected_job_id, data);
  }

  if (["confirmar", "confirmo", "si", "sí"].includes(normalized)) {
    return transition(
      "¡Muchas gracias! ✅ Tu postulación quedó registrada correctamente.\n\nEl equipo de Recursos Humanos revisará la información y, si necesita algo más, te contactará por este medio.",
      "complete",
      current.selected_job_id,
      data,
      true
    );
  }
  if (normalized === "corregir" || normalized === "volver") {
    return transition(
      "Vamos a corregir tus datos. ¿Cuál es tu nombre?",
      "first_name",
      current.selected_job_id,
      {}
    );
  }
  return transition(
    "Respondé *confirmar* para registrar la postulación, *corregir* para empezar los datos nuevamente o *cancelar* para salir.",
    "confirmation",
    current.selected_job_id,
    data
  );
}

function applicationSummary(data: Record<string, string | null>) {
  return `Revisá tus datos antes de registrar la postulación:

*Nombre:* ${[data.first_name, data.last_name].filter(Boolean).join(" ")}
*Identificación:* ${data.identification ?? "No indicada"}
*Correo:* ${data.email ?? "Omitido"}
*Ubicación:* ${[data.district, data.canton, data.province].filter(Boolean).join(", ")}
*Transporte:* ${data.transportation ?? "No indicado"}
*Licencia:* ${data.driver_license ?? "No indicada"}
*Experiencia:* ${data.experience_summary ?? "No indicada"}
*Disponibilidad para iniciar:* ${data.availability ?? "No indicada"}

Respondé *confirmar* para continuar, *corregir* para ingresar los datos nuevamente o *cancelar* para salir.`;
}

function transition(
  replyText: string,
  step: RecruitmentWhatsAppStep,
  selectedJobId: string | null,
  data: Record<string, string | null>,
  complete = false,
  handled = true
): RecruitmentWhatsAppTransition {
  return { replyText, step, selectedJobId, data, complete, handled };
}

function dynamicMenuMessage(welcomeMessage?: string | null) {
  const welcome = welcomeMessage?.trim() ||
    "¡Hola! 👋 Bienvenido(a) a nuestro canal de Recursos Humanos.";

  return `${welcome}

Soy el asistente virtual y estoy aquí para ayudarte paso a paso.

👮 1. Ver vacantes disponibles
💬 2. Hacer otra consulta

Podés elegir una opción o contarme directamente qué necesitás.`;
}

function jobListMessage(jobs: RecruitmentWhatsAppJob[]) {
  const options = jobs.map((job, index) => {
    const detail = [job.department, job.location].filter(Boolean).join(" · ");
    return `${index + 1}. ${job.title}${detail ? ` — ${detail}` : ""}`;
  });
  return `¡Claro que sí! 👮 Estas son las oportunidades disponibles en este momento:\n\n${options.join("\n")}\n\nDecime el número de la vacante que te interesa y te cuento los detalles.\nTambién podés escribir *menú principal* para volver.`;
}

function selectedJobMessage(job: RecruitmentWhatsAppJob) {
  const facts = [
    job.department ? `*Departamento:* ${job.department}` : null,
    job.location ? `*Ubicación:* ${job.location}` : null,
    job.employment_type ? `*Jornada:* ${employmentTypeLabel(job.employment_type)}` : null,
    job.openings_count ? `*Plazas disponibles:* ${job.openings_count}` : null,
    job.closes_at ? `*Fecha límite:* ${formatJobDate(job.closes_at)}` : null,
  ].filter(Boolean);
  const sections = [
    `¡Excelente elección! 🙌 Seleccionaste *${job.title}*.`,
    facts.length ? facts.join("\n") : null,
    job.description ? `*Descripción del puesto:*\n${truncateDetail(job.description)}` : null,
    job.requirements ? `*Requisitos:*\n${truncateDetail(job.requirements)}` : null,
    "Vamos paso a paso. Para comenzar, ¿cuál es tu nombre?",
  ];
  return sections.filter(Boolean).join("\n\n");
}

function findJob(jobs: RecruitmentWhatsAppJob[], normalized: string) {
  const option = Number.parseInt(normalized, 10);
  if (Number.isInteger(option) && option >= 1 && option <= jobs.length) return jobs[option - 1];
  return jobs.find((job) => normalize(job.title) === normalized) ?? null;
}

function isRecruitmentIntent(value: string) {
  return /\b(vacante|vacantes|trabajo|empleo|puesto|postular|postulacion|aplicar|curriculum|curriculo|cv|brete|bretear|oportunidad(?:es)? laboral(?:es)?)\b/.test(value);
}

function isVacancyOption(value: string) {
  return menuOption(value) === 1 ||
    value.includes("vacante") ||
    value.includes("trabajo") ||
    value.includes("empleo");
}

function isGeneralOption(value: string) {
  return menuOption(value) === 2 ||
    value.includes("consulta") ||
    value.includes("informacion general");
}

function menuOption(value: string) {
  const match = value.match(/^(?:opcion\s*)?([12])$/);
  return match ? Number.parseInt(match[1], 10) : null;
}

function isMainMenuCommand(value: string) {
  return value === "menu" ||
    value === "inicio" ||
    value.includes("menu principal") ||
    value.includes("volver al menu") ||
    value.includes("regresar al menu") ||
    value === "volver" ||
    value === "regresar";
}

function optionalAnswer(value: string) {
  return isOptionalAnswer(value) ? null : value;
}

function isOptionalAnswer(value: string) {
  const normalized = normalize(value);
  return normalized === "omitir" || normalized === "no" || normalized === "ninguno";
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function employmentTypeLabel(value: string) {
  return ({
    full_time: "Tiempo completo",
    part_time: "Medio tiempo",
    temporary: "Temporal",
    contract: "Contrato",
    internship: "Pasantía",
  } as Record<string, string>)[value] ?? value;
}

function formatJobDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("es-CR", { dateStyle: "long", timeZone: "America/Costa_Rica" }).format(date);
}

function truncateDetail(value: string, maxLength = 1200) {
  const cleaned = value.replace(/\r/g, "").trim();
  return cleaned.length <= maxLength ? cleaned : `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}