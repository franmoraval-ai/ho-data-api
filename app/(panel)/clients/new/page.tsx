import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewClientForm } from "./new-client-form";

export default async function NewClientPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const supabase = await createClient();
  const [products, modules, templates, templateProducts, templateModules] = await Promise.all([
    supabase.from("products").select("id, name, description").eq("active", true).order("name"),
    supabase.from("dashboard_modules").select("id, name, description").eq("active", true).order("name"),
    supabase.from("industry_templates").select("id, name, industry, description, config").eq("active", true).order("industry").order("name"),
    supabase.from("industry_template_products").select("template_id, product_id, position").order("position"),
    supabase.from("industry_template_modules").select("template_id, dashboard_module_id, position").order("position"),
  ]);

  const templateOptions = (templates.data ?? []).map((template) => ({
    ...template,
    productIds: (templateProducts.data ?? [])
      .filter((item) => item.template_id === template.id)
      .map((item) => item.product_id),
    moduleIds: (templateModules.data ?? [])
      .filter((item) => item.template_id === template.id)
      .map((item) => item.dashboard_module_id),
  }));

  return (
    <div className="page-stack compact-page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Cartera comercial</p><h1>Nuevo cliente</h1><p>Datos y acceso inicial del cliente.</p></div>
      </header>
      <NewClientForm
        modules={modules.data ?? []}
        products={products.data ?? []}
        templates={templateOptions}
      />
    </div>
  );
}
