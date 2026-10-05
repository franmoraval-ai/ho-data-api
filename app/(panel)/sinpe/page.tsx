import { CircleDollarSign, Clock3, Landmark, SearchCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { StatCard } from "@/components/stat-card";
import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cancelSinpePaymentRequest } from "./actions";
import { PaymentRequestForm } from "./payment-request-form";

function money(value: number | string | null) {
  return new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC" }).format(Number(value ?? 0));
}

function date(value: string) {
  return new Intl.DateTimeFormat("es-CR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default async function SinpePage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");

  const supabase = await createClient();
  const [accountsResult, requestsResult, eventsResult] = await Promise.all([
    supabase.from("sinpe_payment_accounts").select("id, bank, sinpe_phone").eq("company_id", membership.companyId).eq("active", true).order("created_at"),
    supabase.from("sinpe_payment_requests").select("id, reference, amount, payer_name, payer_phone, status, expires_at, paid_at, created_at").eq("company_id", membership.companyId).order("created_at", { ascending: false }).limit(50),
    supabase.from("sinpe_payment_events").select("id, bank, amount, payer_name, payer_phone, match_status, confidence, processing_error, created_at").eq("company_id", membership.companyId).order("created_at", { ascending: false }).limit(50),
  ]);
  const accounts = (accountsResult.data ?? []).map((account) => ({ id: account.id, bank: account.bank, sinpePhone: account.sinpe_phone }));
  const requests = requestsResult.data ?? [];
  const events = eventsResult.data ?? [];
  const pending = requests.filter((request) => request.status === "pending").length;
  const paid = requests.filter((request) => request.status === "paid").length;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Pagos verificados</p><h1>SINPE Checker</h1><p>Solicitudes y comprobantes de {membership.companyName}.</p></div>
        <Link className="save-button" href="/settings/sinpe"><Landmark aria-hidden="true" size={16} />Configurar correo</Link>
      </header>
      <section className="metric-grid client-metrics" aria-label="Resumen SINPE">
        <StatCard icon={Clock3} label="Pendientes" value={pending} />
        <StatCard icon={CircleDollarSign} label="Pagadas" value={paid} />
        <StatCard icon={SearchCheck} label="Eventos recibidos" value={events.length} />
        <StatCard icon={Landmark} label="Cuentas activas" value={accounts.length} />
      </section>
      {membership.role !== "viewer" ? <PaymentRequestForm accounts={accounts} /> : null}
      {!accounts.length ? <section className="content-panel"><p className="form-message error">Conecta primero un correo SINPE desde Configuración.</p></section> : null}

      <section className="data-panel">
        <div className="section-heading sinpe-table-heading"><div><p className="eyebrow">Seguimiento</p><h2>Solicitudes recientes</h2></div></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Detalle SINPE</th><th>Pagador</th><th>Monto</th><th>Estado</th><th>Creada</th><th aria-label="Acciones" /></tr></thead><tbody>
          {requests.length ? requests.map((request) => <tr key={request.id}><td><strong>{request.reference}</strong></td><td>{request.payer_name ?? request.payer_phone ?? "Sin identificar"}</td><td>{money(request.amount)}</td><td><span className={`status-badge status-${request.status}`}>{request.status}</span></td><td>{date(request.created_at)}</td><td>{request.status === "pending" && membership.role !== "viewer" ? <form action={cancelSinpePaymentRequest}><input name="request_id" type="hidden" value={request.id} /><button className="table-action danger" type="submit">Cancelar</button></form> : null}</td></tr>) : <tr><td colSpan={6}>No hay solicitudes todavía.</td></tr>}
        </tbody></table></div>
      </section>

      <section className="data-panel">
        <div className="section-heading sinpe-table-heading"><div><p className="eyebrow">Buzón</p><h2>Eventos recibidos</h2></div></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Banco</th><th>Pagador</th><th>Monto</th><th>Resultado</th><th>Confianza</th><th>Recibido</th></tr></thead><tbody>
          {events.length ? events.map((event) => <tr key={event.id}><td>{event.bank ?? "Desconocido"}</td><td>{event.payer_name ?? event.payer_phone ?? "Sin identificar"}</td><td>{money(event.amount)}</td><td><span className={`status-badge status-${event.match_status}`}>{event.match_status}</span>{event.processing_error ? <small className="sinpe-event-error">{event.processing_error}</small> : null}</td><td>{event.confidence}%</td><td>{date(event.created_at)}</td></tr>) : <tr><td colSpan={6}>No se han procesado correos.</td></tr>}
        </tbody></table></div>
      </section>
    </div>
  );
}