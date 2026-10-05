import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewClientForm } from "./new-client-form";

export default async function NewClientPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const supabase = await createClient();
  const [products, modules] = await Promise.all([
    supabase.from("products").select("id, name, description").eq("active", true).order("name"),
    supabase.from("dashboard_modules").select("id, name, description").eq("active", true).order("name"),
  ]);

  return (
    <div className="page-stack compact-page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Cartera comercial</p><h1>Nuevo cliente</h1><p>Datos y acceso inicial del cliente.</p></div>
      </header>
      <NewClientForm modules={modules.data ?? []} products={products.data ?? []} />
    </div>
  );
}