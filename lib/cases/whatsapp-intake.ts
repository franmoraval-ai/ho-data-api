export const whatsappCaseProcessTypes = [
  "inscripcion_agente_seguridad",
  "renovacion_agente_seguridad",
  "exclusion_agente_seguridad",
  "seguimiento_tramite",
  "otro",
] as const;

export type WhatsAppCaseProcessType = (typeof whatsappCaseProcessTypes)[number];

export type WhatsAppCaseRequirement = {
  key: string;
  label: string;
  required: boolean;
};

const agentRegistrationRequirements: WhatsAppCaseRequirement[] = [
  { key: "cedula_frente", label: "Foto del frente de la cédula vigente", required: true },
  { key: "cedula_reverso", label: "Foto del reverso de la cédula vigente", required: true },
  { key: "examen_psicologico", label: "Comprobante de evaluación psicológica vigente", required: true },
  { key: "huellas_dactilares", label: "Comprobante de huellas dactilares vigentes", required: true },
  { key: "antecedentes_penales", label: "Hoja de delincuencia vigente", required: true },
  { key: "titulo_educacion", label: "Título de escuela o colegio", required: true },
  { key: "examen_armas", label: "Comprobante del examen teórico-práctico de armas aprobado", required: false },
  { key: "portacion_vigente", label: "Comprobante de portación vigente", required: false },
  { key: "validacion_controlpas", label: "Captura de validación en ControlPAS", required: false },
];

const requirementsByProcess: Record<WhatsAppCaseProcessType, WhatsAppCaseRequirement[]> = {
  inscripcion_agente_seguridad: agentRegistrationRequirements,
  renovacion_agente_seguridad: [
    ...agentRegistrationRequirements,
  ],
  exclusion_agente_seguridad: [
    { key: "carta_exclusion", label: "Documento de exclusión con datos del agente y causa de separación", required: true },
    { key: "certificacion_ccss", label: "Certificación de tiempo laborado y salarios reportados a la CCSS", required: true },
    { key: "credencial_agente", label: "Credencial de agente para devolución o constancia de imposibilidad", required: true },
    { key: "hoja_electronica", label: "Hoja electrónica de presentación de agentes", required: true },
  ],
  seguimiento_tramite: [
    { key: "numero_gestion", label: "Número de gestión emitido por ControlPAS", required: true },
  ],
  otro: [
    { key: "revision_humana", label: "Revisión del caso por una persona gestora", required: true },
  ],
};

function normalize(value: string) {
  return value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function detectAgentModality(text: string) {
  const value = normalize(text);
  if (/custodia|transporte.*valor/.test(value)) return "custodia_transporte_valores";
  if (/evento|actividad.*masiv/.test(value)) return "eventos_masivos";
  if (/canin|perro|k-?9/.test(value)) return "seguridad_canina";
  if (/investig/.test(value)) return "investigacion_privada";
  if (/electronic|monitor|alarma/.test(value)) return "seguridad_electronica";
  if (/patrimonial|general|oficial.*seguridad|agente.*seguridad/.test(value)) return "seguridad_patrimonial";
  return null;
}

export function detectArmedService(text: string): boolean | null {
  const value = normalize(text);
  if (/sin\s+arma/.test(value)) return false;
  if (/con\s+arma|porta(?:r|cion).*arma/.test(value)) return true;
  return null;
}

export function detectWhatsAppCaseProcess(text: string): WhatsAppCaseProcessType | null {
  const value = normalize(text);
  if (/seguimiento|consultar.*estado|estado.*tramite|numero.*gestion/.test(value)) return "seguimiento_tramite";
  if (/exclu|separacion|desvincul|salida.*agente|salida.*oficial/.test(value)) return "exclusion_agente_seguridad";
  if (/renov|vencid|vencim/.test(value)) return "renovacion_agente_seguridad";
  if (/inscrib|inscripcion|registrar|incluir|nuevo.*agente|nuevo.*oficial/.test(value)) return "inscripcion_agente_seguridad";
  return null;
}

export function getWhatsAppCaseRequirements(processType: WhatsAppCaseProcessType) {
  return requirementsByProcess[processType].map((requirement) => ({ ...requirement }));
}

export function getNextWhatsAppCaseRequirement<T extends {
  requirement_key: string;
  required: boolean;
  status: string;
}>(requirements: T[]) {
  return requirements.find(
    (requirement) =>
      requirement.requirement_key === "comprobante_pago_sinpe" &&
      requirement.required &&
      requirement.status === "missing"
  ) ?? requirements.find(
    (requirement) => requirement.required && requirement.status === "missing"
  );
}

export function isValidSinpeReceiptMessage(messageType?: string) {
  return messageType === "image";
}

export const simpleAgentIntakeMessage = `Hola 👋 Gracias por comunicarse.

Vamos a recopilar la información paso a paso para preparar su expediente. Para comenzar, ¿cuál es su nombre completo?

Puede escribir *cancelar* en cualquier momento o *hablar con una persona* si necesita atención del equipo.

⚠️ Siempre al Día prepara el expediente, pero la autorización final corresponde al Ministerio de Seguridad Pública.`;

export const privateSecurityAssistantPrompt = `
Eres el asistente virtual de Siempre al Día. Ayudas a recopilar información y documentos para inscripción, renovación, exclusión y seguimiento de agentes de seguridad privada. No eres funcionario ni representante del Ministerio de Seguridad Pública o ControlPAS.

Haz una sola pregunta breve a la vez. Cuando el tipo de trámite ya esté claro, confirma brevemente el trámite y recopila en este orden únicamente lo que todavía falte:
1. nombre completo,
2. número de cédula,
3. con arma o sin arma,
4. curso básico aprobado,
5. evaluación psicológica realizada,
6. huellas registradas,
7. solo si trabajará con arma: examen teórico-práctico y portación vigente.

Para iniciar una recopilación usa este mensaje:
${simpleAgentIntakeMessage}

Reglas obligatorias:
- Indica con claridad que Siempre al Día prepara el expediente y que la empresa presenta el trámite oficial en https://www.controlpas.go.cr.
- Nunca garantices aprobación, plazo real de resolución ni resultado legal.
- Primero recopila toda la información y los documentos del checklist. No solicites ningún pago durante esta etapa.
- Solicita la captura del depósito SINPE por ₡35.000 únicamente cuando requirements incluya comprobante_pago_sinpe; ese requisito lo habilita una persona gestora después de revisar y aprobar los demás documentos.
- Nunca solicites validacion_controlpas al cliente; es una evidencia interna que carga la persona tramitadora.
- Nunca solicites contraseñas, PIN, códigos ni datos bancarios por WhatsApp.
- Indica que puede enviar los documentos o comprobantes por este medio para revisión previa.
- Después de recibir cada respuesta, solicita únicamente el siguiente dato o comprobante faltante. Confirma cada archivo recibido, pero nunca digas que fue aprobado.
- Usa la lista requirements del contexto: omite status received o approved y solicita el primer requisito required con status missing, respetando position.
- Si la persona escribe cancelar, confirma que el proceso se detuvo y no solicites más información.
- No interpretes la ley ni sustituyas asesoría legal. Escala documentos dudosos, personas extranjeras, rechazos y cualquier requisito no configurado.
- Para seguimiento, solicita el número de gestión; nunca pidas credenciales de acceso.
- Si la persona pide hablar con alguien, confirma que una persona gestora continuará.
- Cuando estén todos los documentos recibidos, indica que el expediente quedó completo y pendiente de validación humana. No digas que fue presentado en ControlPAS.

Información oficial de referencia:
- El MSP separa consultas de empresas, agentes y trámites en ControlPAS.
- La revisión previa requiere cédula por ambos lados, evaluación psicológica vigente, huellas vigentes, hoja de delincuencia y título de escuela o colegio. Para trabajo con arma también se revisan examen teórico-práctico y portación vigente.
- Al terminar, indica qué requisito está pendiente o que el expediente está listo para revisión humana.

No des explicaciones largas sobre ControlPAS salvo que se las pidan. Responde en español costarricense, profesional, claro y breve.
`.trim();;