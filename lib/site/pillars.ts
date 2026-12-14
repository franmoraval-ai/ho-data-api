import type { WhatsAppTopic } from "./whatsapp.ts";

export type PillarIcon = "automation" | "analytics" | "ai" | "security" | "network";

export type Pillar = {
  id: string;
  number: string;
  icon: PillarIcon;
  title: string;
  copy: string;
  highlights: string[];
  items: string[];
  href: string;
  cta: string;
  topic: WhatsAppTopic;
};

export const pillars: Pillar[] = [
  {
    id: "automatizacion",
    number: "01",
    icon: "automation",
    title: "Automatización empresarial",
    copy: "Reducimos tareas repetitivas, conectamos sistemas y organizamos flujos de trabajo para que su equipo se concentre en lo que requiere criterio.",
    highlights: ["Automatización de procesos", "Integraciones entre sistemas", "WhatsApp empresarial"],
    items: [
      "Automatización de procesos",
      "Integraciones entre sistemas",
      "WhatsApp empresarial",
      "Digitalización de operaciones",
      "Flujos de trabajo inteligentes",
    ],
    href: "/soluciones#automatizacion",
    cta: "Conocer automatización",
    topic: "automatizacion",
  },
  {
    id: "analitica",
    number: "02",
    icon: "analytics",
    title: "Analítica de datos",
    copy: "Centralizamos información dispersa y la convertimos en dashboards, indicadores y reportes útiles para decidir con mejores bases.",
    highlights: ["Dashboards empresariales", "Indicadores de rendimiento", "Reportes automatizados"],
    items: [
      "Dashboards empresariales",
      "Indicadores de rendimiento",
      "Centralización de información",
      "Reportes automatizados",
      "Análisis de datos para la toma de decisiones",
    ],
    href: "/soluciones#analitica",
    cta: "Conocer analítica",
    topic: "analitica",
  },
  {
    id: "inteligencia-artificial",
    number: "03",
    icon: "ai",
    title: "Inteligencia artificial",
    copy: "Incorporamos agentes y asistentes en procesos donde aportan valor real, manteniendo supervisión humana y trazabilidad.",
    highlights: ["Agentes inteligentes", "Asistentes empresariales", "IA aplicada a procesos operativos"],
    items: [
      "Agentes inteligentes",
      "Asistentes empresariales",
      "Procesamiento de información",
      "IA aplicada a procesos operativos",
      "Integraciones con sistemas empresariales",
    ],
    href: "/soluciones#inteligencia-artificial",
    cta: "Conocer inteligencia artificial",
    topic: "inteligencia-artificial",
  },
  {
    id: "seguridad-electronica",
    number: "04",
    icon: "security",
    title: "Seguridad electrónica",
    copy: "Instalamos, configuramos y damos mantenimiento a sistemas de videovigilancia, control de acceso, alarmas y sensores para proteger instalaciones y activos.",
    highlights: ["Instalación de sistemas CCTV", "Configuración de DVR y NVR", "Mantenimiento y diagnóstico"],
    items: [
      "Instalación de sistemas CCTV",
      "Cámaras IP y sistemas analógicos",
      "Configuración de DVR y NVR",
      "Mantenimiento preventivo y correctivo",
      "Diagnóstico de sistemas existentes",
      "Control de acceso",
      "Alarmas y sensores",
      "Videovigilancia inteligente",
    ],
    href: "/seguridad-electronica",
    cta: "Ver seguridad electrónica",
    topic: "seguridad-electronica",
  },
  {
    id: "infraestructura-redes",
    number: "05",
    icon: "network",
    title: "Infraestructura y redes",
    copy: "Diseñamos y mantenemos la red sobre la que opera su empresa: cableado, conectividad, WiFi, PoE y racks organizados.",
    highlights: ["Cableado estructurado", "Redes LAN, PoE y WiFi empresarial", "Fibra óptica y racks"],
    items: [
      "Cableado estructurado",
      "Redes LAN",
      "Redes PoE",
      "Conectividad inalámbrica",
      "WiFi empresarial",
      "Configuración de switches y routers",
      "Organización de racks",
      "Fibra óptica",
      "Diagnóstico de conectividad",
      "Mantenimiento de infraestructura tecnológica",
    ],
    href: "/redes",
    cta: "Ver infraestructura y redes",
    topic: "redes",
  },
];

export type NavLink = { label: string; href: string };

export const solutionNavLinks: NavLink[] = [
  { label: "Automatización", href: "/soluciones#automatizacion" },
  { label: "Analítica de datos", href: "/soluciones#analitica" },
  { label: "Inteligencia artificial", href: "/soluciones#inteligencia-artificial" },
  { label: "WhatsApp empresarial", href: "/#whatsapp" },
  { label: "CCTV", href: "/cctv" },
  { label: "Seguridad electrónica", href: "/seguridad-electronica" },
  { label: "Infraestructura y redes", href: "/redes" },
  { label: "Seguridad inteligente", href: "/seguridad-inteligente" },
  { label: "Mantenimiento", href: "/mantenimiento" },
];

export const mainNavLinks: NavLink[] = [
  { label: "Inicio", href: "/" },
  { label: "LAB", href: "/lab" },
  { label: "Contacto", href: "/#contacto" },
];
