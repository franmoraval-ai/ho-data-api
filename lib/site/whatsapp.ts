import { whatsappNumber } from "./config.ts";

export const whatsappMessages = {
  general: "Hola, me gustaría conocer más sobre HO Data.",
  automatizacion: "Hola, me gustaría conocer cómo automatizar los procesos de mi empresa.",
  analitica: "Hola, me interesa conocer cómo organizar y analizar los datos de mi empresa.",
  "inteligencia-artificial": "Hola, me interesa conocer cómo la inteligencia artificial puede ayudar a mi empresa.",
  "whatsapp-empresarial": "Hola, me interesa conocer más sobre WhatsApp empresarial automatizado.",
  cctv: "Hola, me gustaría solicitar información sobre instalación o mantenimiento de sistemas CCTV.",
  redes: "Hola, me interesa una evaluación de la infraestructura de redes de mi empresa.",
  "seguridad-electronica": "Hola, necesito información sobre soluciones de seguridad electrónica.",
  "seguridad-inteligente": "Hola, me interesa evaluar cómo integrar eventos de seguridad electrónica con automatización e inteligencia artificial.",
  mantenimiento: "Hola, me interesa conocer los planes de mantenimiento tecnológico de HO Data.",
  diagnostico: "Hola, me gustaría solicitar un diagnóstico técnico para mi empresa.",
  lab: "Hola, leí un artículo de HO Data LAB y me gustaría conversar sobre mi caso.",
} as const;

export type WhatsAppTopic = keyof typeof whatsappMessages;

export function buildWhatsAppUrl(topic: WhatsAppTopic = "general") {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessages[topic])}`;
}
