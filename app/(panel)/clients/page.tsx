import { ArrowUpRight, Building2 } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const lifecycleLabels: Record<string, string> = {
  qualified: "Calificado",
  customer: "Cliente",
  paused: "Pausado",
  churned: "Finalizado",
};

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(`${value}T00:00:00`))
    : "Sin definir";
}

export default async function ClientsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const supabase = await createClient();
  const { data: clients } = await supabase
    .from("companies")
    .select("id, name, lifecycle, service_status, commercial_status, primary_contact_name, started_at, next_renewal_at")
    .eq("is_internal", false)
    .in("lifecycle", ["customer", "paused", "churned"])
    .order("name");

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Cartera activa</p><h1>Clientes</h1><p>Empresas que operan con productos y servicios de HO Data.</p></div>
        <span className="record-count">{clients?.length ?? 0} empresas</span>
      </header>
      <section className="data-panel">
        {clients?.length ? (
          <div className="client-list">
            {clients.map((client) => (
              <Link className="client-row" href={`/clients/${client.id}`} key={client.id}>
                <span className="row-icon"><Building2 aria-hidden="true" size={19} /></span>
                <div className="client-main"><strong>{client.name}</strong><span>{client.primary_contact_name ?? "Contacto por definir"}</span></div>
                <div className="client-status"><span className={`stage-badge lifecycle-${client.lifecycle}`}>{lifecycleLabels[client.lifecycle] ?? client.lifecycle}</span><small>{client.service_status}</small></div>
                <div className="client-date"><span>Renovación</span><strong>{formatDate(client.next_renewal_at)}</strong></div>
                <ArrowUpRight aria-hidden="true" size={18} />
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-state"><Building2 aria-hidden="true" size={28} /><h2>No hay clientes registrados</h2><p>Las empresas promovidas a cliente aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}