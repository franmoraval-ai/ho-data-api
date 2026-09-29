export const moduleAnalyticsWidgets: Record<string, Array<{ key: string; label: string }>> = {
  rrhh: [
    { key: "active_employees", label: "Colaboradores activos" },
    { key: "open_candidates", label: "Candidatos abiertos" },
    { key: "pending_requests", label: "Solicitudes pendientes" },
    { key: "active_evaluations", label: "Evaluaciones activas" },
  ],
  analitica: [
    { key: "total_conversations", label: "Conversaciones" },
    { key: "total_messages", label: "Mensajes" },
    { key: "open_leads", label: "Oportunidades abiertas" },
    { key: "won_leads", label: "Oportunidades ganadas" },
  ],
};

export function getConfiguredWidgetKeys(slug: string, config: Record<string, unknown>) {
  const supported = moduleAnalyticsWidgets[slug] ?? [];
  const configured = config.analyticsWidgets;
  if (!Array.isArray(configured)) return supported.map((widget) => widget.key);
  const allowed = new Set(supported.map((widget) => widget.key));
  return configured.filter((key): key is string => typeof key === "string" && allowed.has(key));
}