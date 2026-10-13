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
  | "preferred_schedule"
  | "transportation"
  | "driver_license"
  | "weekend_availability"
  | "experience_summary"
  | "availability"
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

  if (!session || isMainMenuCommand(normalized)) {
    return transition(dynamicMenuMessage(welcomeMessage), "menu", null, {});
  }

  if (current.data.route === "general") {
    return transition("", "menu", null, current.data, false, false);
  }

  if (current.step === "complete") {
    return transition(
      "Su postulación ya fue registrada. Escriba *menú* para consultar otras vacantes.",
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
        "Con gusto. ¿En qué podemos ayudarle?",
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
    return transition("¿Cuáles son sus apellidos?", "last_name", current.selected_job_id, data);
  }
  if (current.step === "last_name") {
    data.last_name = optionalAnswer(value);
    return transition("Indique su número de identificación.", "identification", current.selected_job_id, data);
  }
  if (current.step === "identification") {
    data.identification = value;
    return transition("¿Cuál es su correo electrónico? Puede responder *omitir*.", "email", current.selected_job_id, data);
  }
  if (current.step === "email") {
    if (!isOptionalAnswer(value) && !isEmail(value)) {
      return transition("El correo no parece válido. Escríbalo nuevamente o responda *omitir*.", "email", current.selected_job_id, data);
    }
    data.email = optionalAnswer(value);
    return transition("¿En cuál provincia reside?", "province", current.selected_job_id, data);
  }
  if (current.step === "province") {
    data.province = value;
    return transition("¿En cuál cantón reside?", "canton", current.selected_job_id, data);
  }
  if (current.step === "canton") {
    data.canton = value;
    return transition("¿En cuál distrito reside?", "district", current.selected_job_id, data);
  }
  if (current.step === "district") {
    data.district = value;
    return transition(
      "¿Cuál horario prefiere? Responda *diurno*, *nocturno* o *rotativo*.",
      "preferred_schedule",
      current.selected_job_id,
      data
    );
  }
  if (current.step === "preferred_schedule") {
    data.preferred_schedule = value;
    return transition("¿Cuenta con transporte propio o facilidad de traslado?", "transportation", current.selected_job_id, data);
  }
  if (current.step === "transportation") {
    data.transportation = value;
    return transition("¿Cuenta con licencia de conducir? Indique el tipo o responda *no*.", "driver_license", current.selected_job_id, data);
  }
  if (current.step === "driver_license") {
    data.driver_license = optionalAnswer(value);
    return transition("¿Tiene disponibilidad para trabajar fines de semana?", "weekend_availability", current.selected_job_id, data);
  }
  if (current.step === "weekend_availability") {
    data.weekend_availability = value;
    return transition("Cuéntenos brevemente sobre su experiencia laboral.", "experience_summary", current.selected_job_id, data);
  }
  if (current.step === "experience_summary") {
    data.experience_summary = value;
    return transition("¿Cuál es su disponibilidad para iniciar?", "availability", current.selected_job_id, data);
  }

  data.availability = value;
  return transition(
    "¡Gracias! Su postulación fue registrada. El equipo de Grupo HO revisará su información y le contactará por este medio.",
    "complete",
    current.selected_job_id,
    data,
    true
  );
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
  const welcome = welcomeMessage?.trim() || "¡Bienvenido! ¿En qué podemos ayudarle?";
  return `${welcome}\n\n1. Vacantes activas\n2. Consultas generales\n\nResponda con el número de una opción.`;
}

function jobListMessage(jobs: RecruitmentWhatsAppJob[]) {
  const options = jobs.map((job, index) => {
    const detail = [job.department, job.location].filter(Boolean).join(" · ");
    return `${index + 1}. ${job.title}${detail ? ` — ${detail}` : ""}`;
  });
  return `Estas son nuestras vacantes activas:\n\n${options.join("\n")}\n\nResponda con el número de la vacante que le interesa.\nEscriba *menú principal* para volver.`;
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
    `Seleccionó *${job.title}*.`,
    facts.length ? facts.join("\n") : null,
    job.description ? `*Descripción del puesto:*\n${truncateDetail(job.description)}` : null,
    job.requirements ? `*Requisitos:*\n${truncateDetail(job.requirements)}` : null,
    "Para iniciar su postulación, ¿cuál es su nombre?",
  ];
  return sections.filter(Boolean).join("\n\n");
}

function findJob(jobs: RecruitmentWhatsAppJob[], normalized: string) {
  const option = Number.parseInt(normalized, 10);
  if (Number.isInteger(option) && option >= 1 && option <= jobs.length) return jobs[option - 1];
  return jobs.find((job) => normalize(job.title) === normalized) ?? null;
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
  const match = value.match(/^(?:opcion\\s*)?([12])$/);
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