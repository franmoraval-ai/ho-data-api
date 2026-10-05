import { Archive, ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { canManageClients, getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClientPortfolio, type ClientPortfolioItem } from "./client-portfolio";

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
      <ClientPortfolio clients={(clients ?? []) as ClientPortfolioItem[]} ended={showEnded} referenceDate={new Date().toISOString()} />
    </div>
  );
}