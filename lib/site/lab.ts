import type { WhatsAppTopic } from "./whatsapp.ts";

export const labCategories = [
  { slug: "inteligencia-artificial", label: "Inteligencia artificial" },
  { slug: "automatizacion", label: "Automatización" },
  { slug: "cctv", label: "CCTV" },
  { slug: "seguridad-electronica", label: "Seguridad electrónica" },
  { slug: "redes-y-conectividad", label: "Redes y conectividad" },
  { slug: "ciberseguridad", label: "Ciberseguridad" },
  { slug: "tendencias-tecnologicas", label: "Tendencias tecnológicas" },
  { slug: "casos-de-aplicacion", label: "Casos de aplicación" },
] as const;

export type LabCategorySlug = (typeof labCategories)[number]["slug"];

export type ArticleBlock =
  | { type: "h2"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "note"; text: string };

export type LabArticle = {
  slug: string;
  title: string;
  category: LabCategorySlug;
  summary: string;
  // Sin imagen no se muestra portada; agregue solo recursos con licencia comercial verificada.
  cover?: { src: string; alt: string; width: number; height: number };
  author: string;
  publishedAt: string;
  updatedAt: string;
  body: ArticleBlock[];
  sources: { label: string; url: string }[];
  seo: { title: string; description: string };
  related: string[];
  topic: WhatsAppTopic;
};

export const labArticles: LabArticle[] = [
  {
    slug: "como-saber-si-sus-camaras-de-seguridad-estan-grabando",
    title: "¿Cómo saber si sus cámaras de seguridad realmente están grabando?",
    category: "cctv",
    summary: "Ver la imagen en vivo no garantiza que exista una grabación. Una revisión sencilla permite comprobarlo antes de necesitar una evidencia.",
    author: "Equipo HO Data",
    publishedAt: "2026-12-14",
    updatedAt: "2026-12-14",
    seo: {
      title: "¿Cómo saber si sus cámaras de seguridad están grabando?",
      description: "Guía práctica para verificar que su sistema CCTV graba, cuánto tiempo conserva las imágenes y qué revisar en el DVR o NVR.",
    },
    topic: "cctv",
    related: ["por-que-una-red-empresarial-bien-disenada-mejora-seguridad-y-productividad"],
    body: [
      { type: "p", text: "Es una situación frecuente: la pantalla muestra todas las cámaras, pero cuando se necesita revisar un evento no hay grabación. Ver la imagen en vivo y grabar son dos funciones distintas, y la segunda puede fallar sin que nadie lo note." },
      { type: "h2", text: "1. Compruebe el estado de grabación de cada canal" },
      { type: "p", text: "El DVR o NVR suele tener un indicador por cámara que muestra si está grabando. Revise que todos los canales aparezcan activos y que ninguno figure como desconectado o sin señal." },
      { type: "h2", text: "2. Haga una prueba de reproducción" },
      { type: "p", text: "La verificación más confiable es reproducir material. Elija una cámara, una fecha y una hora de días anteriores, y confirme que existe la grabación, que la imagen es nítida y que no hay cortes." },
      { type: "ul", items: ["Pruebe distintas cámaras, no solo la más cercana al equipo.", "Pruebe horas del día y de la noche.", "Pruebe una fecha lo más antigua posible dentro de la retención esperada."] },
      { type: "h2", text: "3. Revise el modo de grabación" },
      { type: "p", text: "Un sistema puede grabar de forma continua, por horario o solo ante detección de movimiento. Si está configurado por movimiento, un ajuste de sensibilidad inadecuado puede omitir eventos relevantes. Confirme que el modo corresponda a lo que su empresa necesita." },
      { type: "h2", text: "4. Verifique el almacenamiento y la retención" },
      { type: "p", text: "Los discos tienen una capacidad limitada. Cuando se llenan, la mayoría de los equipos sobrescribe las grabaciones más antiguas. La cantidad de días disponibles depende de la capacidad, la cantidad de cámaras y la calidad de grabación." },
      { type: "p", text: "Como referencia, una cámara que graba de forma continua a 4 Mbps genera aproximadamente 43 GB por día. Ocho cámaras con esa configuración generan cerca de 345 GB diarios, de modo que 30 días requerirían alrededor de 10,4 TB de capacidad disponible. La compresión, el modo de grabación y el formato de cada equipo modifican esta cifra." },
      { type: "h2", text: "5. Confirme la fecha y la hora" },
      { type: "p", text: "Si el reloj del equipo está desfasado, será difícil ubicar un evento o presentarlo como referencia. Compruebe que la fecha y la hora sean correctas y, si el equipo lo permite, que se sincronicen con un servidor de hora." },
      { type: "h2", text: "6. Revise el registro de eventos del equipo" },
      { type: "p", text: "Muchos grabadores guardan un registro con fallas de disco, pérdidas de señal, reinicios o cortes de energía. Una revisión periódica permite detectar problemas recurrentes antes de que afecten una grabación importante." },
      { type: "h2", text: "7. Considere la energía y la red" },
      { type: "ul", items: ["Un corte eléctrico puede detener la grabación; un respaldo de energía reduce ese riesgo.", "En sistemas IP, un switch o un cable defectuoso puede dejar una cámara sin comunicación.", "Los discos duros tienen vida útil limitada y conviene reemplazarlos según el estado que reporte el equipo."] },
      { type: "note", text: "Si no puede reproducir grabaciones de los días esperados, si alguna cámara aparece sin señal o si el equipo reporta errores de disco, conviene solicitar un diagnóstico técnico del sistema." },
      { type: "h2", text: "Una rutina sencilla" },
      { type: "ol", items: ["Cada semana, reproduzca una muestra de varias cámaras.", "Cada mes, revise el registro de eventos y el estado de los discos.", "Dos veces al año, solicite una revisión física de cámaras, cableado y equipos.", "Tras cualquier cambio en la red o en la alimentación eléctrica, repita la prueba de reproducción."] },
      { type: "p", text: "Las imágenes de personas pueden ser datos personales. Defina quién accede a las grabaciones, por cuánto tiempo se conservan y consulte la normativa aplicable en Costa Rica." },
    ],
    sources: [
      { label: "PRODHAB, Agencia de Protección de Datos de los Habitantes de Costa Rica", url: "https://www.prodhab.go.cr/" },
    ],
  },
  {
    slug: "que-es-la-inteligencia-artificial-y-como-puede-ayudar-a-una-pequena-empresa",
    title: "¿Qué es la inteligencia artificial y cómo puede ayudar a una pequeña empresa?",
    category: "inteligencia-artificial",
    summary: "Una explicación sin tecnicismos de qué es la IA, dónde aporta valor en una empresa pequeña y qué precauciones conviene tomar.",
    author: "Equipo HO Data",
    publishedAt: "2026-12-14",
    updatedAt: "2026-12-14",
    seo: {
      title: "¿Qué es la inteligencia artificial y cómo ayuda a una pequeña empresa?",
      description: "Qué es la IA, ejemplos de uso en pequeñas empresas, límites y recomendaciones para empezar con un proceso concreto.",
    },
    topic: "inteligencia-artificial",
    related: ["por-que-una-red-empresarial-bien-disenada-mejora-seguridad-y-productividad"],
    body: [
      { type: "p", text: "La inteligencia artificial (IA) es un conjunto de técnicas que permiten a un sistema realizar tareas que normalmente requieren criterio humano, como entender un texto, clasificar información, resumir un documento o responder una consulta." },
      { type: "h2", text: "Cómo se diferencia de la automatización tradicional" },
      { type: "p", text: "Una automatización clásica sigue reglas fijas: si ocurre A, hacer B. Funciona muy bien cuando el proceso es predecible. La IA es útil cuando la información es menos estructurada, por ejemplo mensajes escritos por clientes con distintas formas de expresar lo mismo. En la práctica, ambas se combinan." },
      { type: "h2", text: "Dónde puede aportar valor a una empresa pequeña" },
      { type: "ul", items: ["Atender preguntas frecuentes de clientes y derivar a una persona cuando sea necesario.", "Clasificar y ordenar mensajes, correos o solicitudes.", "Extraer datos de documentos o formularios para evitar digitarlos manualmente.", "Resumir conversaciones o informes largos.", "Preparar borradores de respuestas o reportes para que una persona los revise."] },
      { type: "h2", text: "Límites que conviene conocer" },
      { type: "ul", items: ["Puede equivocarse o generar respuestas que suenan seguras pero son incorrectas.", "Su resultado depende de la calidad de la información que recibe.", "No reemplaza la supervisión humana en decisiones importantes.", "El uso de datos personales exige cuidado y atención a la normativa aplicable."] },
      { type: "h2", text: "Cómo empezar de forma razonable" },
      { type: "ol", items: ["Elija un proceso concreto, repetitivo y que hoy consuma tiempo.", "Defina qué información usa y quién revisa el resultado.", "Pruebe con un alcance pequeño antes de ampliarlo.", "Mida el resultado: tiempo ahorrado, errores y satisfacción de quienes lo usan.", "Mantenga una persona responsable de supervisar y corregir."] },
      { type: "h2", text: "Gestión de riesgos" },
      { type: "p", text: "Existen marcos voluntarios que ayudan a las organizaciones a considerar la confiabilidad y los riesgos de los sistemas de IA. Uno ampliamente conocido es el marco de gestión de riesgos de IA publicado por NIST, que puede servir como referencia conceptual aun para empresas pequeñas." },
      { type: "note", text: "Si quiere evaluar un caso de uso concreto, el mejor punto de partida es describir el proceso actual: qué entra, qué se hace manualmente y qué resultado se espera." },
    ],
    sources: [
      { label: "NIST, Artificial Intelligence Risk Management Framework (AI RMF 1.0)", url: "https://doi.org/10.6028/NIST.AI.100-1" },
      { label: "PRODHAB, Agencia de Protección de Datos de los Habitantes de Costa Rica", url: "https://www.prodhab.go.cr/" },
    ],
  },
  {
    slug: "por-que-una-red-empresarial-bien-disenada-mejora-seguridad-y-productividad",
    title: "¿Por qué una red empresarial bien diseñada mejora la seguridad y la productividad?",
    category: "redes-y-conectividad",
    summary: "Cableado, segmentación, WiFi y documentación: qué hace que una red sea estable, segura y fácil de mantener.",
    author: "Equipo HO Data",
    publishedAt: "2026-12-14",
    updatedAt: "2026-12-14",
    seo: {
      title: "Por qué una red empresarial bien diseñada mejora seguridad y productividad",
      description: "Cableado estructurado, segmentación, PoE y WiFi: claves para una red empresarial estable y segura.",
    },
    topic: "redes",
    related: ["como-saber-si-sus-camaras-de-seguridad-estan-grabando"],
    body: [
      { type: "p", text: "La red es la base sobre la que funcionan las aplicaciones en la nube, la telefonía, los puntos de venta y los sistemas de cámaras. Cuando crece sin planificación, aparecen caídas, lentitud y riesgos que son difíciles de rastrear." },
      { type: "h2", text: "Productividad: menos interrupciones" },
      { type: "ul", items: ["El cableado de buena calidad y bien instalado reduce cortes intermitentes.", "Un switch con capacidad adecuada evita cuellos de botella cuando varios equipos trabajan a la vez.", "Una planificación de cobertura WiFi evita zonas sin señal o con rendimiento bajo.", "Una red documentada permite encontrar la causa de una falla más rápido."] },
      { type: "h2", text: "Seguridad: separar para limitar el impacto" },
      { type: "p", text: "Una práctica habitual es la segmentación: dividir la red en zonas, por ejemplo equipos de oficina, invitados y cámaras, de modo que un problema en una zona no se extienda a las demás. Los switches administrables permiten crear estas separaciones mediante redes virtuales (VLAN)." },
      { type: "ul", items: ["Cambiar las claves de fábrica de routers, switches, cámaras y puntos de acceso.", "Mantener actualizado el firmware de los equipos.", "Ofrecer una red de invitados aislada de la red interna.", "Respaldar las configuraciones de los equipos de red.", "Limitar quién tiene acceso administrativo."] },
      { type: "h2", text: "PoE: alimentar dispositivos por el cable de red" },
      { type: "p", text: "Power over Ethernet permite alimentar cámaras IP y puntos de acceso con el mismo cable de datos. Cada switch dispone de un presupuesto total de potencia: si se conectan más dispositivos de los que puede alimentar, algunos dejarán de funcionar. El estándar IEEE 802.3af entrega hasta 15,4 W por puerto, 802.3at hasta 30 W y 802.3bt hasta 60 o 90 W, según el tipo de equipo." },
      { type: "h2", text: "Cableado estructurado y racks" },
      { type: "p", text: "Un canal de cable de par trenzado para Ethernet tiene una longitud máxima de 100 metros. Un cableado rotulado y un rack ordenado facilitan el mantenimiento y reducen errores al conectar o desconectar equipos." },
      { type: "h2", text: "Qué revisar en su empresa" },
      { type: "ol", items: ["¿Existe un diagrama o inventario actualizado de la red?", "¿Las cámaras y los equipos de oficina comparten la misma red sin separación?", "¿Hay zonas con señal WiFi deficiente?", "¿Las claves administrativas son únicas y están protegidas?", "¿El switch tiene presupuesto PoE suficiente para los dispositivos conectados?"] },
      { type: "note", text: "Estas son pautas generales. El diseño adecuado depende del tamaño del sitio, el número de usuarios y los sistemas que dependen de la red." },
    ],
    sources: [
      { label: "NIST, Cybersecurity Framework (CSF) 2.0", url: "https://doi.org/10.6028/NIST.CSWP.29" },
      { label: "IEEE 802.3 Ethernet Working Group (estándares Ethernet y Power over Ethernet)", url: "https://www.ieee802.org/3/" },
    ],
  },
];

export function getLabArticle(slug: string) {
  return labArticles.find((article) => article.slug === slug) ?? null;
}

export function getCategoryLabel(slug: LabCategorySlug) {
  return labCategories.find((category) => category.slug === slug)?.label ?? slug;
}

export function articleWordCount(article: LabArticle) {
  return article.body
    .flatMap((block) => ("items" in block ? block.items : [block.text]))
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}

export function readingMinutes(article: LabArticle) {
  return Math.max(1, Math.round(articleWordCount(article) / 200));
}
