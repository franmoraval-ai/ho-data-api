import { LayoutDashboard } from "lucide-react";
import { redirect } from "next/navigation";

import { ModuleIcon } from "@/components/module-icon";
import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { ModuleStatusControl } from "./module-status-control";

export default async function ModuleCatalogPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClientPortfolio(membership.role, membership.isInternal)) redirect("/settings");

  const supabase = await createClient();
  const [catalog, assignments] = await Promise.all([
    supabase.from("dashboard_modules").select("id, name, slug, description, icon, route, active").order("name"),
    supabase.from("company_dashboard_modules").select("dashboard_module_id").eq("enabled", true),
  ]);
  const assignmentCounts = new Map<string, number>();
  for (const assignment of assignments.data ?? []) {
    assignmentCounts.set(assignment.dashboard_module_id, (assignmentCounts.get(assignment.dashboard_module_id) ?? 0) + 1);
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Capacidades globales</p><h1>Módulos</h1><p>Disponibilidad del dashboard para todas las empresas.</p></div>
        <span className="record-count">{catalog.data?.length ?? 0} módulos</span>
      </header>
      {catalog.data?.length ? <section className="product-catalog-grid">
        {catalog.data.map((module) => <article className="content-panel product-catalog-card" key={module.id}>
          <span className="metric-icon"><ModuleIcon name={module.icon} size={20} /></span>
          <div><h2>{module.name}</h2><code>{module.route}</code></div>
          <p>{module.description ?? "Sin descripción."}</p>
          <footer>
            <div><span className={module.active ? "status-dot active" : "status-dot"}>{module.active ? "Activo" : "Inactivo"}</span><strong>{assignmentCounts.get(module.id) ?? 0} empresas</strong></div>
            <ModuleStatusControl active={module.active} id={module.id} />
          </footer>
        </article>)}
      </section> : <section className="data-panel"><div className="empty-state"><LayoutDashboard aria-hidden="true" size={28} /><h2>No hay módulos</h2><p>El catálogo aparecerá aquí cuando esté disponible.</p></div></section>}
    </div>
  );
}