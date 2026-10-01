import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { NewClientForm } from "./new-client-form";

export default async function NewClientPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  return (
    <div className="page-stack compact-page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Cartera comercial</p><h1>Nuevo cliente</h1><p>Crea la empresa antes de configurar sus productos, usuarios y canales.</p></div>
      </header>
      <NewClientForm />
    </div>
  );
}