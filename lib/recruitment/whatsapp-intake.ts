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
  hasMedia = false,
  initialData = {},
}: {
  jobs: RecruitmentWhatsAppJob[];
  message: string;
  session: RecruitmentWhatsAppSession | null;
  welcomeMessage?: string | null;
  hasMedia?: boolean;
  initialData?: Record<string, string | null>;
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
    if (hasMedia) {
      if (Object.keys(initialData).length > 0) {
        return transition(
          `Recibí tu archivo y quedó guardado en esta conversación. Para asociarlo correctamente a tu postulación, elegí primero una vacante:\n\n${jobListMessage(jobs)}`,
          "job_selection",
          null,
          initialData
        );
      }
      return transition(
        "Recibí tu archivo y quedó guardado. Para indicar a qué proceso corresponde, respondé *1* si querés postularte a una vacante o *2* si es otra consulta de Recursos Humanos.",
        "menu",
        null,
        initialData
      );
    }
    if (!isRecruitmentIntent(normalized)) {
      return transition("", "menu", null, {}, false, false);
    }
    return transition(jobListMessage(jobs), "job_selection", null, initialData);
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
    if (hasMedia && !value) {
      return transition(
        `También recibí este archivo y lo conservaré en la conversación. Ahora indicame el número de la vacante:\n\n${jobListMessage(jobs)}`,
        "job_selection",
        null,
        current.data
      );
    }
    if (isMultipleJobSelection(normalized)) {
      return transition(
        `¡Con gusto podés postularte a varias! Para no mezclar tus datos, registremos una vacante a la vez. Elegí primero el número de una:\n\n${jobListMessage(jobs)}`,
        "job_selection",
        null,
        current.data
      );
    }
    const selectedJob = findJob(jobs, normalized);
    if (!selectedJob) {
      return transition(
        `No pude identificar esa vacante. Podés responder solo con el número o escribir el puesto y la ubicación.\n\n${jobListMessage(jobs)}`,
        "job_selection",
        null,
        current.data
      );
    }
    return transition(
      selectedJobMessage(selectedJob, current.data),
      nextStepAfterJobSelection(current.data),
      selectedJob.id,
      current.data
    );
  }

  const activeJob = jobs.find((job) => job.id === current.selected_job_id) ?? null;
  const requirementDisclosure = detectRequirementDisclosure(normalized, activeJob);
  if (requirementDisclosure) {
    const data = {
      ...current.data,
      requirement_observations: appendObservation(
        current.data.requirement_observations,
        requirementDisclosure.observation
      ),
    };
    return transition(
      `${requirementDisclosure.reply}\n\nPara continuar con tu postulación: ${promptForStep(current.step, data)}`,
      current.step,
      current.selected_job_id,
      data
    );
  }

  const jobQuestionReply = answerJobQuestion(normalized, activeJob);
  if (jobQuestionReply) {
    return transition(
      `${jobQuestionReply}\n\nPara continuar con tu postulación: ${promptForStep(current.step, current.data)}`,
      current.step,
      current.selected_job_id,
      current.data
    );
  }

  const changedJob = findJob(jobs, normalized);
  if (
    changedJob &&
    changedJob.id !== current.selected_job_id &&
    isExplicitJobSelection(value, changedJob)
  ) {
    return transition(
      `Listo, cambié la postulación a *${changedJob.title}*${changedJob.location ? ` en *${changedJob.location}*` : ""}. Conservé los datos que ya me diste.\n\n${promptForStep(current.step, current.data)}`,
      current.step,
      changedJob.id,
      current.data
    );
  }

  if (hasMedia && !value) {
    return transition(
      `Archivo recibido y guardado. Para continuar: ${promptForStep(current.step, current.data)}`,
      current.step,
      current.selected_job_id,
      current.data
    );
  }

  if (!value && current.step !== "last_name" && current.step !== "email") {
    return transition("Necesito una respuesta para continuar.", current.step, current.selected_job_id, current.data);
  }

  const data = { ...current.data };
  if (current.step === "first_name") {
    const parsedName = parseNameAnswer(value);
    if (!parsedName) {
      return transition(
        "Ese mensaje parece corresponder a una vacante o contiene números. Para evitar mezclar tu expediente, escribime únicamente tu nombre completo.",
        "first_name",
        current.selected_job_id,
        data
      );
    }
    data.first_name = parsedName.firstName;
    if (parsedName.lastName) {
      data.last_name = parsedName.lastName;
      if (parsedName.location) data.district = parsedName.location;
      if (parsedName.identification) {
        data.identification = parsedName.identification;
        return transition(
          `¡Mucho gusto, ${parsedName.firstName}! 😊 Ya guardé tu nombre completo y tu identificación${parsedName.location ? `, además de que vivís en ${parsedName.location}` : ""}. ¿Cuál es tu correo electrónico? Si preferís no indicarlo, podés responder *omitir*.`,
          "email",
          current.selected_job_id,
          data
        );
      }
      return transition(
        `¡Mucho gusto, ${parsedName.firstName}! 😊 Ya guardé tu nombre completo${parsedName.location ? ` y que vivís en ${parsedName.location}` : ""}. Ahora compartime tu número de identificación.`,
        "identification",
        current.selected_job_id,
        data
      );
    }
    if (parsedName.location) data.district = parsedName.location;
    return transition(`¡Mucho gusto, ${parsedName.firstName}! 😊 ¿Cuáles son tus apellidos?`, "last_name", current.selected_job_id, data);
  }
  if (current.step === "last_name") {
    if (!isOptionalAnswer(value) && !isPersonName(value)) {
      return transition("Para evitar mezclar los datos, escribime únicamente tus apellidos o respondé *omitir*.", "last_name", current.selected_job_id, data);
    }
    data.last_name = optionalAnswer(value);
    return transition("Perfecto. Para identificar correctamente tu expediente, compartime tu número de identificación.", "identification", current.selected_job_id, data);
  }
  if (current.step === "identification") {
    const identification = parseIdentificationAnswer(value);
    if (!identification) {
      return transition(
        "Ese dato no parece un número de identificación. Enviame la identificación usando números (puede llevar guiones).",
        "identification",
        current.selected_job_id,
        data
      );
    }
    data.identification = identification;
    return transition("¿Cuál es tu correo electrónico? Si preferís no indicarlo, podés responder *omitir*.", "email", current.selected_job_id, data);
  }
  if (current.step === "email") {
    if (!isOptionalAnswer(value) && !isEmail(value)) {
      return transition("Parece que ese correo está incompleto. Revisalo o respondé *omitir* para continuar.", "email", current.selected_job_id, data);
    }
    data.email = optionalAnswer(value);
    if (data.province && data.canton && data.district) {
      return transition("Ya tengo registrada tu ubicación. ¿Contás con transporte propio o facilidad para trasladarte?", "transportation", current.selected_job_id, data);
    }
    if (data.province && data.canton) {
      return transition("Ya tengo registradas tu provincia y cantón. ¿Cuál es tu distrito?", "district", current.selected_job_id, data);
    }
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
    if (data.experience_summary) {
      return transition("Ya tengo registrada tu experiencia. Ya casi terminamos 🙌 ¿Cuál es tu disponibilidad para iniciar?", "availability", current.selected_job_id, data);
    }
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
${data.requirement_observations ? `*Observaciones sobre requisitos:* ${data.requirement_observations}\n` : ""}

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

function selectedJobMessage(job: RecruitmentWhatsAppJob, data: Record<string, string | null> = {}) {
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
    data.first_name
      ? `Ya tengo registrado tu nombre como *${[data.first_name, data.last_name].filter(Boolean).join(" ")}*. ${promptForStep(nextStepAfterJobSelection(data), data)}`
      : "Vamos paso a paso. Para comenzar, ¿cuál es tu nombre completo?",
  ];
  return sections.filter(Boolean).join("\n\n");
}

function nextStepAfterJobSelection(data: Record<string, string | null>): RecruitmentWhatsAppStep {
  if (!data.first_name) return "first_name";
  if (!data.last_name) return "last_name";
  if (!data.identification) return "identification";
  if (!data.email) return "email";
  return "province";
}

function answerJobQuestion(value: string, job: RecruitmentWhatsAppJob | null) {
  if (!job) return null;

  if (/\b(salario|sueldo|paga|pagan|remuneracion|cuanto pagan|cuanto seria)\b/.test(value)) {
    return "El salario no está indicado en la publicación. RR.HH. te confirmará el monto y las condiciones antes de avanzar.";
  }
  if (/\b(horario|jornada|turno|turnos)\b/.test(value)) {
    const schedule = [job.employment_type ? employmentTypeLabel(job.employment_type) : null, job.description]
      .filter(Boolean)
      .join(". ");
    return schedule
      ? `La información publicada sobre el horario es: ${truncateDetail(schedule, 700)}`
      : "El horario no está indicado en la publicación; RR.HH. te lo confirmará.";
  }
  if (/\b(requisito|requisitos|necesito|documentos|documentacion)\b/.test(value) && /\?|cual|cuales|que /i.test(value)) {
    return job.requirements
      ? `Estos son los requisitos publicados:\n${truncateDetail(job.requirements, 900)}`
      : "Los requisitos detallados serán confirmados por RR.HH.";
  }
  if (/\b(donde|ubicacion|lugar|zona)\b/.test(value)) {
    return job.location
      ? `La vacante está ubicada en *${job.location}*.`
      : "La ubicación será confirmada por RR.HH.";
  }
  if (/\b(funciones|responsabilidades|que se hace|de que trata)\b/.test(value)) {
    return job.description
      ? `Estas son las funciones publicadas:\n${truncateDetail(job.description, 900)}`
      : "El detalle de funciones será confirmado por RR.HH.";
  }
  return null;
}

function detectRequirementDisclosure(value: string, job: RecruitmentWhatsAppJob | null) {
  if (!job) return null;
  const requirements = normalize(job.requirements ?? "");
  const negative = /\b(no tengo|no cuento|no poseo|no dispongo|sin|vencid[oa]|se vencio|esta vencid[oa])\b/;
  if (!negative.test(value)) return null;

  const disclosures = [
    {
      pattern: /\b(portacion|porte|carnet de armas|permiso de armas)\b/,
      label: "No cuenta con portación vigente",
      required: /portacion|armas/.test(requirements),
    },
    {
      pattern: /\b(acreditacion|carnet de seguridad|agente de seguridad)\b/,
      label: "No cuenta con acreditación vigente",
      required: /acreditacion|carnet de seguridad|agente de seguridad/.test(requirements),
    },
    {
      pattern: /\b(licencia|licencia de conducir)\b/,
      label: "No cuenta con licencia de conducir",
      required: /licencia/.test(requirements),
    },
    {
      pattern: /\b(experiencia|he trabajado|trabajado)\b/,
      label: "Indica no contar con experiencia",
      required: /experiencia/.test(requirements),
    },
  ];
  const disclosure = disclosures.find((item) => item.pattern.test(value));
  if (!disclosure) return null;

  return {
    observation: disclosure.label,
    reply: disclosure.required
      ? `Gracias por aclararlo. Esta vacante indica ese punto como requisito. Lo dejaré registrado para que RR.HH. lo revise; podría ser indispensable para avanzar.`
      : `Gracias por aclararlo. Lo dejaré registrado para que RR.HH. lo revise según las condiciones de la vacante.`,
  };
}

function appendObservation(current: string | null | undefined, observation: string) {
  const observations = (current ?? "").split(" · ").filter(Boolean);
  if (!observations.includes(observation)) observations.push(observation);
  return observations.join(" · ");
}

function findJob(jobs: RecruitmentWhatsAppJob[], normalized: string) {
  const optionMatch = normalized.match(/^(?:opcion\s*)?(\d+)(?:\s*$|\s*[.)]\s*|\s+-\s+)/);
  const option = optionMatch ? Number.parseInt(optionMatch[1], 10) : Number.NaN;
  if (Number.isInteger(option) && option >= 1 && option <= jobs.length) return jobs[option - 1];

  const exact = jobs.find((job) => normalize(job.title) === normalized);
  if (exact) return exact;

  const candidates = jobs
    .map((job) => {
      const title = normalize(job.title);
      const location = normalize(job.location ?? "");
      const department = normalize(job.department ?? "");
      let score = normalized.includes(title) ? 4 : 0;
      if (location && normalized.includes(location)) score += 2;
      if (department && normalized.includes(department)) score += 1;
      const titleWords = significantWords(title);
      score += titleWords.filter((word) => normalized.includes(word)).length;
      return { job, score };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0] && candidates[0].score >= 4 &&
    (!candidates[1] || candidates[0].score > candidates[1].score)
    ? candidates[0].job
    : null;
}

function isMultipleJobSelection(value: string) {
  return /^(ambas|ambos|las dos|los dos|todas|todos)$/.test(value);
}

function isExplicitJobSelection(value: string, job: RecruitmentWhatsAppJob) {
  const normalized = normalize(value);
  return /^\s*(?:opcion\s*)?\d+\s*[-.)]?/i.test(value) ||
    normalized.includes(normalize(job.title)) ||
    Boolean(job.location && normalized.includes(normalize(job.location)));
}

function significantWords(value: string) {
  const ignored = new Set(["de", "del", "la", "el", "para", "en", "y"]);
  return value.split(/\s+/).filter((word) => word.length >= 3 && !ignored.has(word));
}

function parseNameAnswer(value: string) {
  const locationMatch = value.match(/(?:^|\n|,)\s*(?:vivo|resido|soy)\s+en\s+([^\n,]+)/i);
  const identificationMatch = value.match(/(?:\bced(?:ula)?\b\s*[:.#-]?\s*)?((?:\d[\s-]?){9,15})\b/i);
  const identification = identificationMatch?.[1]?.replace(/\s+/g, "") ?? null;
  const withoutLocation = value
    .replace(/(?:^|\n|,)\s*(?:vivo|resido|soy)\s+en\s+[^\n,]+/i, " ")
    .replace(/\bced(?:ula)?\b\s*[:.#-]?\s*(?=(?:\d[\s-]?){9,15}\b)/i, " ")
    .replace(/(?:\d[\s-]?){9,15}\b/, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!isPersonName(withoutLocation)) return null;
  const words = withoutLocation.split(/\s+/);
  if (words.length === 1) {
    return {
      firstName: words[0],
      lastName: null,
      location: locationMatch?.[1]?.trim() ?? null,
      identification,
    };
  }
  const surnameStart = words.length >= 3 ? words.length - 2 : 1;
  return {
    firstName: words.slice(0, surnameStart).join(" "),
    lastName: words.slice(surnameStart).join(" "),
    location: locationMatch?.[1]?.trim() ?? null,
    identification,
  };
}

function isPersonName(value: string) {
  const normalized = normalize(value);
  return /^[a-zñ' -]{2,80}$/i.test(normalized) &&
    !/\b(oficial|seguridad|vacante|puesto|rrhh|recursos humanos|opcion)\b/.test(normalized);
}

function parseIdentificationAnswer(value: string) {
  const normalized = normalize(value);
  const withoutLabel = normalized
    .replace(/^\s*(?:cedula|ced|identificacion)\s*[:.#-]?\s*/, "")
    .replace(/\s*(?:cedula|ced|identificacion)\s*$/, "")
    .trim();
  const digits = withoutLabel.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15 && /^[\d\s-]+$/.test(withoutLabel)
    ? withoutLabel
    : null;
}

function promptForStep(step: RecruitmentWhatsAppStep, data: Record<string, string | null>) {
  const prompts: Partial<Record<RecruitmentWhatsAppStep, string>> = {
    first_name: data.first_name ? "Confirmame nuevamente tu nombre completo." : "¿Cuál es tu nombre completo?",
    last_name: "¿Cuáles son tus apellidos?",
    identification: "Compartime tu número de identificación.",
    email: "¿Cuál es tu correo electrónico? También podés responder *omitir*.",
    province: "¿En cuál provincia vivís?",
    canton: "¿En cuál cantón?",
    district: "¿Cuál es tu distrito?",
    transportation: "¿Contás con transporte propio o facilidad para trasladarte?",
    driver_license: "¿Tenés licencia de conducir? Indicame el tipo o respondé *no*.",
    experience_summary: "Contame brevemente sobre tu experiencia laboral.",
    availability: "¿Cuál es tu disponibilidad para iniciar?",
    confirmation: applicationSummary(data),
  };
  return prompts[step] ?? "Continuemos con tu postulación.";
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
