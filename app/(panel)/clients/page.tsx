import { Archive, ArrowLeft, ArrowUpRight, Building2, Plus } from "lucide-react";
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

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ ended?: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageClients(membership)) redirect("/dashboard");

  const showEnded = (await searchParams).ended === "true";
  const supabase = await createClient();
  let clientsQuery = supabase
    .from("companies")
    .select("id, name, lifecycle, service_status, commercial_status, primary_contact_name, started_at, next_renewal_at")
    .eq("is_internal", false)
    .order("name");
  clientsQuery = showEnded
    ? clientsQuery.eq("lifecycle", "churned")
    : clientsQuery.in("lifecycle", ["customer", "paused"]);
  const { data: clients } = await clientsQuery;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Cartera comercial</p><h1>{showEnded ? "Clientes finalizados" : "Clientes"}</h1><p>{showEnded ? "Relaciones comerciales cerradas con su historial conservado." : "Empresas que operan con productos y servicios de HO Data."}</p></div>
        <div className="page-header-actions"><span className="record-count">{clients?.length ?? 0} empresas</span>{!showEnded ? <Link className="save-button" href="/clients/new"><Plus aria-hidden="true" size={16} />Nuevo cliente</Link> : null}<Link className="archive-toggle" href={showEnded ? "/clients" : "/clients?ended=true"}>{showEnded ? <ArrowLeft aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}{showEnded ? "Volver a cartera" : "Ver finalizados"}</Link></div>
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
          <div className="empty-state"><Building2 aria-hidden="true" size={28} /><h2>{showEnded ? "No hay clientes finalizados" : "No hay clientes activos"}</h2><p>{showEnded ? "Las relaciones finalizadas aparecerán aquí." : "Las empresas promovidas a cliente aparecerán aquí."}</p></div>
        )}
      </section>
    </div>
  );
}