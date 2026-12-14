import type { WhatsAppTopic } from "./whatsapp.ts";

export type ServiceSlug =
  | "cctv"
  | "seguridad-electronica"
  | "redes"
  | "seguridad-inteligente"
  | "mantenimiento";

export type Availability = "disponible" | "a-medida" | "evaluacion";

export type AvailabilityGroup = {
  status: Availability;
  title: string;
  description: string;
  items: string[];
};

export type DetailSection = {
  id: string;
  kicker: string;
  title: string;
  intro?: string;
  groups?: { title: string; text: string }[];
  checklist?: string[];
  note?: string;
};

export type ServicePage = {
  slug: ServiceSlug;
  path: string;
  navLabel: string;
  seo: { title: string; description: string };
  keywords: string[];
  kicker: string;
  h1: string;
  lead: string;
  description: string[];
  topic: WhatsAppTopic;
  media: string;
  problems: { title: string; text: string }[];
  services: { title: string; text: string }[];
  benefits: string[];
  method: { title: string; text: string }[];
  faqs: { question: string; answer: string }[];
  sections?: DetailSection[];
  availability?: AvailabilityGroup[];
  notice?: string;
  related: ServiceSlug[];
};

const standardMethod = (evaluation: string): ServicePage["method"] => [
  { title: "Evaluación", text: evaluation },
  { title: "Propuesta", text: "Documentamos el alcance, los equipos y las etapas de trabajo para que usted decida con información clara." },
  { title: "Implementación", text: "Ejecutamos el trabajo por etapas, procurando afectar lo mínimo posible la operación diaria." },
  { title: "Pruebas y entrega", text: "Verificamos el funcionamiento con usted y dejamos documentados los ajustes y accesos relevantes." },
  { title: "Seguimiento", text: "Acordamos revisiones y soporte según las necesidades de su empresa." },
];

export const servicePages: ServicePage[] = [
  {
    slug: "cctv",
    path: "/cctv",
    navLabel: "CCTV",
    seo: {
      title: "Instalación y mantenimiento de CCTV en Costa Rica",
      description: "Instalación de cámaras de seguridad para empresas, configuración de DVR y NVR, mantenimiento y diagnóstico de sistemas CCTV en Costa Rica.",
    },
    keywords: [
      "instalación de cámaras de seguridad Costa Rica",
      "mantenimiento CCTV Costa Rica",
      "cámaras de seguridad para empresas",
      "configuración DVR y NVR",
    ],
    kicker: "Videovigilancia y CCTV",
    h1: "Videovigilancia que graba cuando usted la necesita.",
    lead: "Instalamos, configuramos y damos mantenimiento a sistemas CCTV para empresas, y revisamos los sistemas que ya tiene instalados.",
    description: [
      "Un sistema de cámaras solo cumple su función si graba, conserva las imágenes el tiempo necesario y permite encontrar un evento cuando hace falta. Por eso trabajamos el sistema completo: cámaras, grabador, almacenamiento, red y configuración.",
      "Atendemos instalaciones nuevas, ampliaciones y sistemas existentes que presentan fallas o que nunca fueron revisados.",
    ],
    topic: "cctv",
    media: "Cámaras y grabador instalados",
    problems: [
      { title: "Cámaras que no graban", text: "La imagen en vivo funciona, pero el grabador no conserva el material o dejó de grabar sin que nadie lo notara." },
      { title: "Retención insuficiente", text: "El almacenamiento se llena y las grabaciones antiguas se sobrescriben antes de lo que la empresa necesita." },
      { title: "Imágenes que no permiten identificar", text: "Ángulos, iluminación o configuración inadecuados reducen el valor de la grabación como evidencia." },
      { title: "Sistemas sin mantenimiento", text: "Equipos sin revisión periódica, sin inventario y sin documentación de claves y configuración." },
      { title: "Equipos mezclados sin criterio", text: "Combinaciones de cámaras y grabadores acumuladas con el tiempo que dificultan la operación y el soporte." },
    ],
    services: [
      { title: "Instalación de sistemas CCTV", text: "Diseño del recorrido de cámaras, instalación física y puesta en marcha." },
      { title: "Cámaras IP y sistemas analógicos", text: "Trabajamos con tecnología IP y analógica, y evaluamos si conviene conservar, ampliar o migrar lo existente." },
      { title: "Configuración de DVR y NVR", text: "Parámetros de grabación, almacenamiento, usuarios, fecha y hora, y acceso remoto cuando el equipo lo permite." },
      { title: "Mantenimiento preventivo y correctivo", text: "Revisiones periódicas y reparación de fallas en cámaras, cableado y grabadores." },
      { title: "Diagnóstico de sistemas existentes", text: "Revisión del estado real del sistema y recomendaciones priorizadas." },
      { title: "Videovigilancia inteligente", text: "Funciones de analítica sujetas a la compatibilidad de los equipos y a una evaluación técnica previa." },
    ],
    benefits: [
      "Mayor certeza de que las cámaras están grabando",
      "Retención de grabaciones acorde con sus necesidades",
      "Mejor calidad de imagen en las zonas críticas",
      "Sistema documentado y más fácil de mantener",
      "Un solo interlocutor para cámaras, grabación y red",
    ],
    method: standardMethod("Visitamos el sitio o revisamos su sistema actual para definir zonas, equipos y condiciones de instalación."),
    faqs: [
      { question: "¿Cámaras IP o analógicas?", answer: "Depende del sitio y de lo que ya esté instalado. Las cámaras IP ofrecen más flexibilidad y resolución; los sistemas analógicos pueden ser suficientes y aprovechar el cableado existente. Lo definimos durante la evaluación." },
      { question: "¿Qué diferencia hay entre DVR y NVR?", answer: "El DVR graba señales de cámaras analógicas y el NVR graba cámaras IP a través de la red. Algunos equipos son híbridos y admiten ambos tipos." },
      { question: "¿Pueden revisar un sistema que ya tengo instalado?", answer: "Sí. Hacemos un diagnóstico de cámaras, grabador, almacenamiento y configuración, y le entregamos recomendaciones." },
      { question: "¿Cuánto tiempo se conservan las grabaciones?", answer: "Depende de la capacidad de almacenamiento, la cantidad de cámaras, la calidad de grabación y el modo de grabación. Se calcula según cada caso." },
      { question: "¿Puedo ver las cámaras desde el celular?", answer: "En muchos equipos es posible. Se evalúa la compatibilidad y se configura de forma segura, con usuarios y claves propios." },
      { question: "¿Qué debo considerar sobre privacidad?", answer: "Las imágenes de personas pueden ser datos personales. Conviene definir qué se graba, quién accede y por cuánto tiempo, y consultar la normativa aplicable en Costa Rica, como la Ley N.º 8968, con asesoría legal cuando corresponda." },
      { question: "¿Cuánto cuesta?", answer: "El costo depende de la cantidad de cámaras, el tipo de equipo, el cableado y las condiciones del sitio. Preparamos una cotización personalizada después de la evaluación." },
    ],
    related: ["mantenimiento", "redes", "seguridad-electronica"],
  },
  {
    slug: "seguridad-electronica",
    path: "/seguridad-electronica",
    navLabel: "Seguridad electrónica",
    seo: {
      title: "Seguridad electrónica para empresas en Costa Rica",
      description: "Soluciones de seguridad electrónica en Costa Rica: videovigilancia, control de acceso, alarmas y sensores, con diagnóstico, instalación y mantenimiento.",
    },
    keywords: [
      "seguridad electrónica Costa Rica",
      "control de acceso para empresas",
      "alarmas y sensores",
      "cámaras de seguridad para empresas",
    ],
    kicker: "Seguridad electrónica",
    h1: "Seguridad que protege. Tecnología que conecta.",
    lead: "Diseñamos soluciones de seguridad electrónica que permiten proteger activos y mantener la continuidad operativa de su empresa.",
    description: [
      "La seguridad electrónica protege instalaciones, personas y activos físicos mediante sistemas como videovigilancia, control de acceso, alarmas y sensores. Es distinta de la seguridad y privacidad de los datos de la plataforma HO Data, que se describe en la sección de datos y privacidad de la página de inicio.",
      "Combinamos la instalación y el mantenimiento de estos sistemas con la infraestructura de red que los sostiene.",
      "Un sitio rara vez necesita un solo sistema. Una puerta controlada, un sensor que avisa de una apertura y una cámara que registra lo ocurrido se complementan: cada uno cubre lo que los otros no pueden. Por eso empezamos entendiendo qué se quiere proteger y de qué riesgos, y recién después proponemos equipos.",
      "Atendemos instalaciones nuevas, ampliaciones y sistemas existentes que requieren diagnóstico, ajuste o mantenimiento.",
    ],
    topic: "seguridad-electronica",
    media: "Sistemas de seguridad electrónica integrados",
    problems: [
      { title: "Sistemas que no se comunican entre sí", text: "Cámaras, alarmas y accesos operan por separado, sin una visión coordinada del sitio." },
      { title: "Control de acceso poco claro", text: "No existe registro confiable de quién ingresa a cada área ni en qué momento." },
      { title: "Alarmas sin revisión", text: "Sensores desconfigurados o fuera de servicio que nadie detecta hasta que ocurre un incidente." },
      { title: "Instalaciones sin diagnóstico", text: "Equipos acumulados sin evaluar si siguen cubriendo los riesgos actuales de la empresa." },
      { title: "Llaves y códigos sin control", text: "Llaves duplicadas o códigos compartidos que no permiten saber quién ingresó ni retirar un acceso con rapidez." },
      { title: "Falsas alarmas frecuentes", text: "Sensores mal ubicados o sin ajuste generan avisos innecesarios, y con el tiempo el equipo deja de prestarles atención." },
      { title: "Comportamiento incierto ante cortes de energía", text: "No está definido si las puertas quedan abiertas o cerradas cuando falla la electricidad, ni si el sistema cuenta con respaldo." },
    ],
    services: [
      { title: "Videovigilancia y CCTV", text: "Cámaras IP o analógicas, grabador, almacenamiento y configuración para registrar y consultar lo que ocurre en el sitio. El detalle está en la página de CCTV." },
      { title: "Control de acceso", text: "Lectores, cerraduras eléctricas y controladoras para definir quién entra a cada área y en qué horario, con registro de cada ingreso." },
      { title: "Alarmas y sensores", text: "Panel, teclado, sensores de movimiento, contactos magnéticos, sirenas y botones de pánico organizados por zonas, con pruebas de funcionamiento." },
      { title: "Diagnóstico de sistemas existentes", text: "Revisión de cobertura, estado de los equipos, cableado, energía y configuración, con un informe de hallazgos priorizados." },
      { title: "Mantenimiento preventivo y correctivo", text: "Revisiones periódicas de sensores, baterías, lectores, cerraduras y cámaras, y atención de fallas. Los planes se describen en la página de mantenimiento." },
      { title: "Videovigilancia inteligente", text: "Funciones de analítica de video sujetas a la compatibilidad de los equipos y a una evaluación técnica previa; no se ofrecen como producto operativo." },
    ],
    benefits: [
      "Visión integral de los riesgos físicos del sitio",
      "Menos puntos ciegos entre cámaras, alarmas y accesos",
      "Registro de quién ingresa a cada área y cuándo",
      "Equipos con mantenimiento, inventario y documentación",
      "Menos falsas alarmas gracias a un diseño y un ajuste cuidadosos",
      "Comportamiento definido ante cortes de energía",
      "Base de red preparada para crecer",
    ],
    method: standardMethod("Revisamos el sitio, los riesgos que preocupan a la empresa y los sistemas existentes."),
    sections: [
      {
        id: "seguridad-por-capas",
        kicker: "Enfoque",
        title: "Seguridad por capas",
        intro: "Ningún dispositivo resuelve por sí solo la seguridad de un sitio. Un diseño sólido combina varias capas que se complementan, de modo que si una falla, otra sigue aportando protección.",
        groups: [
          { title: "Disuasión", text: "Señalización, iluminación y cámaras visibles que reducen la probabilidad de un incidente." },
          { title: "Detección", text: "Sensores y alarmas que identifican una intrusión o una condición anormal." },
          { title: "Control de acceso", text: "Reglas sobre quién puede entrar, a qué áreas y en qué horario." },
          { title: "Verificación", text: "Video que permite confirmar qué ocurrió y dónde." },
          { title: "Respuesta", text: "Procedimientos y avisos que llevan la información a la persona que debe actuar." },
          { title: "Registro", text: "Eventos, accesos y grabaciones disponibles para su revisión posterior." },
        ],
      },
      {
        id: "control-de-acceso",
        kicker: "Control de acceso",
        title: "Qué incluye un sistema de control de acceso",
        intro: "Un sistema de control de acceso decide quién puede abrir cada puerta y cuándo, y deja registro de cada uso. Se diseña según las áreas que se desean proteger y la cantidad de personas que las utilizan.",
        groups: [
          { title: "Identificación", text: "Tarjetas o llaveros de proximidad, teclados con código, lectores biométricos o combinaciones de ellos. Cada método tiene ventajas distintas en comodidad, costo y nivel de control." },
          { title: "Cierre de la puerta", text: "Cerraduras eléctricas, electroimanes u otros dispositivos. La elección depende del tipo de puerta y de cómo debe comportarse ante un corte de energía." },
          { title: "Controladora y software", text: "Gestionan usuarios, permisos, horarios y el registro de eventos." },
          { title: "Salida y emergencia", text: "Botón de salida y mecanismos que permitan evacuar con seguridad. Las salidas de emergencia deben respetar la normativa de seguridad humana aplicable." },
          { title: "Energía y respaldo", text: "Fuentes y baterías de respaldo para que el sistema se comporte de forma definida durante una falla eléctrica." },
        ],
        note: "Conviene definir de antemano si, ante un corte de energía, cada puerta debe quedar abierta (priorizando la evacuación de las personas) o cerrada (priorizando la protección del activo). No hay una respuesta única: depende del tipo de puerta y del riesgo.",
      },
      {
        id: "alarmas-y-sensores",
        kicker: "Alarmas y sensores",
        title: "Cómo funciona un sistema de alarma",
        intro: "Una alarma detecta eventos mediante sensores distribuidos por zonas. Un panel central los interpreta y activa avisos, como una sirena o una notificación.",
        groups: [
          { title: "Panel y teclado", text: "Es el centro del sistema: recibe las señales de los sensores, se arma y desarma con un código y define qué hacer ante cada evento." },
          { title: "Sensores de movimiento", text: "Detectan movimiento en un área interior. Su ubicación y ajuste influyen en las falsas alarmas, por ejemplo por mascotas o corrientes de aire." },
          { title: "Contactos magnéticos", text: "Detectan la apertura de puertas y ventanas." },
          { title: "Sirenas y botones de pánico", text: "Avisan en el sitio y permiten solicitar ayuda de forma manual." },
          { title: "Otros sensores", text: "Según las condiciones del sitio, pueden evaluarse detectores de rotura de vidrio u otros sensores específicos." },
          { title: "Notificación", text: "Los avisos pueden configurarse hacia las personas responsables. Los métodos disponibles dependen del panel y se confirman en la evaluación." },
        ],
        note: "Una alarma bien diseñada reduce las falsas alarmas: zonas definidas con criterio, sensores bien ubicados y pruebas periódicas de funcionamiento y baterías.",
      },
      {
        id: "evaluacion-del-sitio",
        kicker: "Diagnóstico",
        title: "Qué revisamos en la evaluación del sitio",
        checklist: [
          "Accesos y perímetro: puertas, ventanas, portones y puntos de entrada",
          "Zonas críticas: bodegas, cajas, cuartos de equipos y áreas restringidas",
          "Cobertura actual de cámaras, alarmas y control de acceso",
          "Estado de los equipos existentes y su compatibilidad",
          "Iluminación en accesos y zonas con cámaras",
          "Cableado, energía y respaldo disponibles",
          "Red de datos que sostiene los dispositivos",
          "Personas, horarios y reglas de acceso de la operación",
        ],
      },
      {
        id: "informacion-para-cotizar",
        kicker: "Para comenzar",
        title: "Qué información ayuda a preparar una cotización",
        checklist: [
          "Tipo de sitio y ubicación aproximada: local, oficina, bodega, condominio u otro",
          "Cantidad de puertas o áreas que desea controlar o proteger",
          "Sistemas ya instalados (cámaras, alarma, control de acceso) y su estado",
          "Cantidad aproximada de personas que usan los accesos y sus horarios",
          "Si busca instalación nueva, ampliación, reparación o revisión",
          "Necesidades de integración con otros sistemas",
          "Fotografías del sitio, si las tiene a mano",
        ],
        note: "Con esta información coordinamos un diagnóstico técnico. La cotización es personalizada y se prepara después de esa evaluación.",
      },
    ],
    faqs: [
      { question: "¿Qué incluye la seguridad electrónica?", answer: "Normalmente videovigilancia, control de acceso, alarmas y sensores. El alcance se define según el sitio y las necesidades de cada empresa." },
      { question: "¿Es lo mismo que la seguridad de la información?", answer: "No. La seguridad electrónica protege instalaciones y activos físicos. La seguridad de la información protege datos y sistemas digitales." },
      { question: "¿Pueden integrarse sistemas de distintas marcas?", answer: "En algunos casos sí, según la compatibilidad de los equipos. Lo verificamos durante el diagnóstico antes de comprometer un alcance." },
      { question: "¿Ofrecen monitoreo permanente?", answer: "Esta página describe instalación, configuración, diagnóstico y mantenimiento. Cualquier modalidad de monitoreo se evalúa y se confirma por separado." },
      { question: "¿Qué diferencia hay entre control de acceso con tarjeta, código o biometría?", answer: "La tarjeta o el llavero es práctico y permite dar de baja a un usuario sin cambiar cerraduras. El código es sencillo, pero puede compartirse. La biometría identifica a la persona, aunque su costo y su operación son distintos y debe tratarse con especial cuidado por ser información personal. Muchas instalaciones combinan métodos según el área." },
      { question: "¿Qué pasa con las puertas si se va la luz?", answer: "Depende de cómo se diseñe cada puerta: algunas quedan abiertas sin energía y otras cerradas, y se complementan con baterías de respaldo. Las salidas de emergencia deben permitir evacuar y cumplir la normativa de seguridad humana aplicable. Lo definimos con usted durante el diagnóstico." },
      { question: "¿Las alarmas generan falsas alarmas?", answer: "Pueden ocurrir si los sensores están mal ubicados, mal ajustados o sin mantenimiento. Un buen diseño de zonas, el ajuste de sensibilidad y las pruebas periódicas reducen ese riesgo." },
      { question: "¿Qué mantenimiento requieren estos sistemas?", answer: "Revisión periódica de sensores, baterías, lectores, cerraduras, cámaras y almacenamiento de grabaciones, además de la actualización de usuarios y códigos. La frecuencia se define según el sitio." },
      { question: "¿Cómo solicito una cotización?", answer: "Escríbanos por WhatsApp para coordinar un diagnóstico técnico. La cotización se prepara de forma personalizada." },
    ],
    related: ["cctv", "redes", "seguridad-inteligente", "mantenimiento"],
  },
  {
    slug: "redes",
    path: "/redes",
    navLabel: "Infraestructura y redes",
    seo: {
      title: "Infraestructura y redes empresariales en Costa Rica",
      description: "Instalación de redes empresariales en Costa Rica: cableado estructurado, redes PoE, WiFi, fibra óptica, racks, switches y routers.",
    },
    keywords: [
      "instalación de redes empresariales",
      "cableado estructurado Costa Rica",
      "redes PoE",
      "WiFi empresarial",
    ],
    kicker: "Infraestructura y redes",
    h1: "Una red bien diseñada sostiene toda la operación.",
    lead: "Diseñamos, instalamos y mantenemos la infraestructura de red de su empresa: cableado, conectividad, WiFi, PoE y racks organizados.",
    description: [
      "Las cámaras, los equipos de punto de venta, la telefonía y las aplicaciones en la nube dependen de una red estable. Una infraestructura improvisada genera caídas, lentitud y dificultades para encontrar la causa de cada falla.",
      "Evaluamos su red actual, ordenamos lo existente y proponemos mejoras por etapas.",
    ],
    topic: "redes",
    media: "Rack de comunicaciones y cableado ordenado",
    problems: [
      { title: "Cortes y lentitud sin causa clara", text: "La red falla de forma intermitente y no hay documentación que permita diagnosticar el origen." },
      { title: "Cobertura WiFi irregular", text: "Zonas sin señal o con rendimiento bajo que afectan al equipo y a los clientes." },
      { title: "Racks y cableado desordenados", text: "Cables sin identificar y equipos sin orden que complican el mantenimiento y aumentan el riesgo de errores." },
      { title: "Dispositivos alimentados de forma improvisada", text: "Cámaras y puntos de acceso con alimentación sin planificar, sin presupuesto de potencia PoE." },
      { title: "Falta de separación entre usos", text: "Invitados, cámaras y equipos de oficina en la misma red sin criterios de segmentación." },
    ],
    services: [
      { title: "Cableado estructurado", text: "Instalación y rotulación ordenada del cableado de datos." },
      { title: "Redes LAN y PoE", text: "Diseño y configuración de la red local y de la alimentación de dispositivos por Ethernet." },
      { title: "Conectividad inalámbrica y WiFi empresarial", text: "Planificación de cobertura e instalación de puntos de acceso." },
      { title: "Configuración de switches y routers", text: "Parámetros de red, segmentación y respaldo de configuraciones." },
      { title: "Organización de racks", text: "Orden físico, identificación y documentación de equipos y puertos." },
      { title: "Fibra óptica", text: "Enlaces de fibra entre edificios o áreas cuando la distancia o el rendimiento lo justifican." },
      { title: "Diagnóstico de conectividad", text: "Identificación de cuellos de botella y puntos de falla." },
      { title: "Mantenimiento de infraestructura tecnológica", text: "Revisión periódica y atención de incidencias." },
    ],
    benefits: [
      "Conectividad más estable para el trabajo diario",
      "Mejor base para cámaras, WiFi y sistemas en la nube",
      "Red ordenada, documentada y más fácil de soportar",
      "Posibilidad de separar usos para reducir riesgos",
    ],
    method: standardMethod("Levantamos el estado de su red: equipos, cableado, cobertura, puertos y puntos de falla."),
    faqs: [
      { question: "¿Qué es el cableado estructurado?", answer: "Es un sistema de cableado ordenado y rotulado que conecta puestos de trabajo, equipos y racks según un diseño, en lugar de conexiones improvisadas." },
      { question: "¿Qué es PoE?", answer: "Power over Ethernet permite alimentar dispositivos como cámaras IP y puntos de acceso a través del mismo cable de red, siempre que el switch tenga suficiente presupuesto de potencia." },
      { question: "¿Cuándo conviene la fibra óptica?", answer: "Cuando se necesitan enlaces largos entre edificios o áreas, mayor capacidad o aislamiento eléctrico. Se evalúa según el caso." },
      { question: "¿Pueden revisar una red existente?", answer: "Sí. Realizamos un diagnóstico de conectividad y le presentamos hallazgos y recomendaciones priorizadas." },
      { question: "¿Cuánto cuesta una instalación de red?", answer: "Depende del número de puntos, la distancia, el tipo de cableado y los equipos. Preparamos una cotización personalizada luego de la evaluación." },
    ],
    related: ["cctv", "seguridad-electronica", "mantenimiento"],
  },
  {
    slug: "seguridad-inteligente",
    path: "/seguridad-inteligente",
    navLabel: "Seguridad inteligente",
    seo: {
      title: "Seguridad inteligente: seguridad electrónica con IA y automatización",
      description: "Propuesta de seguridad inteligente en Costa Rica: eventos de seguridad electrónica integrados con automatización, WhatsApp y dashboards, sujeta a evaluación técnica.",
    },
    keywords: [
      "seguridad inteligente",
      "videovigilancia inteligente",
      "inteligencia artificial para empresas",
      "automatización empresarial Costa Rica",
    ],
    kicker: "Seguridad electrónica + HO Data",
    h1: "Seguridad inteligente: conectar eventos con decisiones.",
    lead: "Evaluamos cómo integrar la información de sus sistemas de seguridad electrónica con automatización, alertas, reportes y dashboards.",
    description: [
      "Esta propuesta conecta nuestros servicios de seguridad electrónica con las capacidades de HO Data en automatización, WhatsApp empresarial, analítica e inteligencia artificial.",
      "Son soluciones sujetas a evaluación técnica. Dependen de los equipos instalados, de su compatibilidad y de la autorización del cliente. A continuación se distingue con claridad lo que existe hoy de lo que se desarrolla a medida o se encuentra en exploración.",
    ],
    topic: "seguridad-inteligente",
    media: "Panel de eventos y dispositivos conectados",
    problems: [
      { title: "Eventos que nadie ve a tiempo", text: "Los equipos registran incidentes que quedan en el grabador y no llegan a quien debe actuar." },
      { title: "Información dispersa", text: "Cámaras, alarmas, mantenimientos y reportes viven en sistemas separados." },
      { title: "Reportes manuales", text: "Los incidentes se documentan a mano, con poco seguimiento y sin indicadores." },
      { title: "Dispositivos sin supervisión", text: "No se sabe qué equipos están fuera de línea hasta que se necesitan." },
    ],
    services: [
      { title: "Diagnóstico de integración", text: "Revisamos qué datos pueden obtenerse de sus equipos y bajo qué condiciones." },
      { title: "Diseño de flujos de alerta", text: "Definimos quién recibe qué aviso, por qué canal y con qué reglas." },
      { title: "Dashboards y reportes", text: "Indicadores de eventos, estado de dispositivos y mantenimientos." },
      { title: "Integración con procesos empresariales", text: "Conexión con los sistemas de gestión que la empresa ya utiliza, cuando es técnicamente viable." },
    ],
    benefits: [
      "Menos tiempo entre un evento y la acción humana",
      "Información de seguridad centralizada y consultable",
      "Reportes de incidentes más ordenados",
      "Decisiones respaldadas por datos",
    ],
    method: standardMethod("Revisamos equipos, protocolos de integración disponibles y necesidades operativas antes de comprometer un alcance."),
    availability: [
      {
        status: "disponible",
        title: "Disponible hoy en la plataforma HO Data",
        description: "Capacidades que ya existen en la plataforma y no dependen de conectarse a cámaras o grabadores.",
        items: [
          "Dashboards e indicadores operativos",
          "Avisos operativos por WhatsApp con seguimiento del estado de entrega",
          "Registro y seguimiento de inspecciones, casos y listas de verificación",
        ],
      },
      {
        status: "a-medida",
        title: "Desarrollo a medida, sujeto a evaluación técnica",
        description: "Se diseñan para cada cliente y requieren evaluar equipos, protocolos y autorización.",
        items: [
          "Alertas automatizadas por eventos",
          "Integración de eventos con WhatsApp",
          "Reportes de incidentes",
          "Dashboards de seguridad electrónica",
          "Seguimiento de mantenimientos",
          "Centralización de eventos",
          "Integración con sistemas de gestión empresarial",
        ],
      },
      {
        status: "evaluacion",
        title: "En exploración, requieren pruebas de factibilidad",
        description: "No se ofrecen como productos operativos. Se estudian caso por caso.",
        items: [
          "Detección inteligente de personas y vehículos",
          "Monitoreo del estado de dispositivos",
        ],
      },
    ],
    notice: "Hoy la plataforma HO Data no está conectada a cámaras, grabadores ni sistemas de seguridad reales de clientes. Cualquier conexión requiere un acuerdo y una autorización específicos.",
    faqs: [
      { question: "¿Ya funciona la detección de personas y vehículos?", answer: "No la presentamos como un producto operativo. Es una capacidad que se explora mediante pruebas de factibilidad según los equipos y condiciones de cada caso." },
      { question: "¿Pueden enviar alertas de mis cámaras por WhatsApp?", answer: "Es una integración a medida sujeta a evaluación técnica. Depende de que el equipo permita exponer eventos y de la autorización del cliente." },
      { question: "¿Necesito cambiar mis cámaras?", answer: "No necesariamente. El diagnóstico determina qué equipos pueden integrarse y cuáles no." },
      { question: "¿Qué pasa con la privacidad de las imágenes?", answer: "Cualquier integración debe definir qué datos se comparten, con quién y por cuánto tiempo, respetando la normativa aplicable." },
      { question: "¿Cómo comenzamos?", answer: "Con un diagnóstico técnico. Escríbanos por WhatsApp para coordinarlo." },
    ],
    related: ["seguridad-electronica", "cctv", "mantenimiento"],
  },
  {
    slug: "mantenimiento",
    path: "/mantenimiento",
    navLabel: "Mantenimiento",
    seo: {
      title: "Mantenimiento y soporte tecnológico para empresas en Costa Rica",
      description: "Planes de mantenimiento de CCTV, redes e infraestructura tecnológica en Costa Rica: revisiones preventivas, soporte correctivo, inventario y reportes periódicos.",
    },
    keywords: [
      "mantenimiento CCTV Costa Rica",
      "mantenimiento de redes empresariales",
      "soporte tecnológico para empresas",
    ],
    kicker: "Mantenimiento y soporte",
    h1: "Mantenimiento que evita descubrir fallas tarde.",
    lead: "Planes de mantenimiento y soporte para sistemas de seguridad electrónica, redes e infraestructura tecnológica, diseñados según cada empresa.",
    description: [
      "Los sistemas tecnológicos fallan cuando nadie los revisa. Un contrato de mantenimiento convierte las revisiones en una rutina, con registro de lo encontrado y recomendaciones para corregirlo.",
      "No publicamos tarifas fijas: cada plan se define después de una evaluación de los equipos y de la frecuencia de visitas que su operación requiere.",
    ],
    topic: "mantenimiento",
    media: "Revisión técnica de equipos",
    problems: [
      { title: "Fallas que se descubren cuando ya es tarde", text: "Una cámara fuera de servicio o un disco lleno se detecta justo cuando hace falta una grabación." },
      { title: "Sin inventario ni documentación", text: "Nadie sabe con certeza qué equipos hay, dónde están ni cómo se configuraron." },
      { title: "Soporte improvisado", text: "Cada falla se atiende desde cero, sin historial de intervenciones." },
      { title: "Falta de reportes", text: "La gerencia no recibe información clara sobre el estado de la infraestructura." },
    ],
    services: [
      { title: "Mantenimiento preventivo de CCTV", text: "Limpieza, revisión de ángulos, alimentación y funcionamiento de cámaras." },
      { title: "Mantenimiento correctivo", text: "Atención y reparación de fallas en equipos y cableado." },
      { title: "Revisión del almacenamiento de grabaciones", text: "Verificación de discos, retención y reproducción de pruebas." },
      { title: "Verificación de cámaras", text: "Comprobación de imagen, grabación y conectividad de cada cámara." },
      { title: "Diagnóstico de infraestructura de red", text: "Revisión de switches, cableado, cobertura y puertos." },
      { title: "Documentación técnica e inventario", text: "Registro de equipos, ubicaciones, configuraciones y accesos autorizados." },
      { title: "Soporte remoto", text: "Cuando sea técnicamente viable y esté autorizado por el cliente." },
      { title: "Reportes periódicos", text: "Resumen de revisiones, hallazgos y recomendaciones." },
    ],
    benefits: [
      "Detección temprana de fallas",
      "Historial documentado de cada equipo",
      "Planes ajustados a su operación",
      "Menos interrupciones y menos improvisación",
    ],
    method: [
      { title: "Evaluación inicial", text: "Revisamos el estado de los equipos y la infraestructura." },
      { title: "Inventario", text: "Documentamos equipos, ubicaciones y configuración." },
      { title: "Plan de mantenimiento", text: "Definimos alcance, frecuencia y responsables." },
      { title: "Ejecución", text: "Realizamos las revisiones y atendemos las fallas acordadas." },
      { title: "Reportes", text: "Entregamos informes periódicos con hallazgos y recomendaciones." },
    ],
    faqs: [
      { question: "¿Qué incluye un plan de mantenimiento?", answer: "Se define a medida. Puede incluir revisiones preventivas, atención correctiva, verificación de grabaciones, inventario, documentación, soporte remoto y reportes." },
      { question: "¿Con qué frecuencia se hacen las visitas?", answer: "Depende de la criticidad del sistema y de la cantidad de equipos. Se acuerda durante la evaluación." },
      { question: "¿Cuánto cuesta?", answer: "No publicamos precios. Preparamos una cotización personalizada luego de la evaluación." },
      { question: "¿Pueden mantener equipos que no instalaron ustedes?", answer: "En muchos casos sí. Primero hacemos un diagnóstico para conocer su estado y limitaciones." },
      { question: "¿El soporte remoto está disponible siempre?", answer: "Solo cuando el equipo y la red lo permiten y el cliente lo autoriza." },
    ],
    related: ["cctv", "redes", "seguridad-electronica"],
  },
];

export function getServicePage(slug: ServiceSlug) {
  const page = servicePages.find((item) => item.slug === slug);
  if (!page) throw new Error(`Unknown service page: ${slug}`);
  return page;
}
