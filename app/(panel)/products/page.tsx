import { PackageCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { ProductStatusControl } from "./product-status-control";

export default async function ProductsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.isInternal) redirect("/dashboard");
  const canManageProducts = canManageClientPortfolio(membership.role, membership.isInternal);

  const supabase = await createClient();
  const [catalogResult, assignmentsResult] = await Promise.all([
    supabase.from("products").select("id, name, slug, description, active, created_at").order("name"),
    supabase.from("company_products").select("product_id, status").eq("status", "active"),
  ]);
  const assignmentCounts = new Map<string, number>();
  for (const assignment of assignmentsResult.data ?? []) {
    assignmentCounts.set(assignment.product_id, (assignmentCounts.get(assignment.product_id) ?? 0) + 1);
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Oferta HO Data</p><h1>Productos</h1><p>Catálogo comercial y contratación activa por empresa.</p></div>
        <span className="record-count">{catalogResult.data?.length ?? 0} productos</span>
      </header>
      <section className="product-catalog-grid">
        {catalogResult.data?.map((product) => (
          <article className="content-panel product-catalog-card" key={product.id}>
            <span className="metric-icon"><PackageCheck aria-hidden="true" size={20} /></span>
            <div><h2>{product.name}</h2><code>{product.slug}</code></div>
            <p>{product.description ?? "Sin descripción."}</p>
            <footer>
              <div><span className={product.active ? "status-dot active" : "status-dot"}>{product.active ? "Activo" : "Inactivo"}</span><strong>{assignmentCounts.get(product.id) ?? 0} clientes</strong></div>
              {canManageProducts ? <ProductStatusControl active={product.active} id={product.id} /> : null}
            </footer>
          </article>
        ))}
      </section>
    </div>
  );
}