import { Mail, Power } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { setSinpeMailboxStatus } from "./actions";
import { SinpeMailboxForm, type SinpeMailboxValues } from "./mailbox-form";

type AccountRow = {
  id: string;
  bank: string;
  sinpe_phone: string;
  sinpe_mailbox_integrations: Array<{
    id: string;
    email_address: string;
    imap_host: string;
    imap_port: number;
    imap_secure: boolean;
    username: string;
    active: boolean;
    last_synced_at: string | null;
    last_error: string | null;
  }>;
};

export default async function SinpeSettingsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!["owner", "admin", "manager"].includes(membership.role)) redirect("/settings");

  const supabase = await createClient();
  const { data } = await supabase
    .from("sinpe_payment_accounts")
    .select(`
      id, bank, sinpe_phone,
      sinpe_mailbox_integrations(
        id, email_address, imap_host, imap_port, imap_secure, username,
        active, last_synced_at, last_error
      )
    `)
    .eq("company_id", membership.companyId)
    .order("created_at");
  const accounts = (data ?? []) as AccountRow[];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">SINPE Checker</p><h1>Correos de pago</h1><p>Conexiones IMAP de {membership.companyName}.</p></div>
        <span className="role-pill"><Mail aria-hidden="true" size={17} />{accounts.length} conectados</span>
      </header>

      <div className="sinpe-settings-stack">
        {accounts.map((account) => {
          const integration = account.sinpe_mailbox_integrations[0];
          if (!integration) return null;
          const values: SinpeMailboxValues = {
            accountId: account.id,
            bank: account.bank,
            sinpePhone: account.sinpe_phone,
            emailAddress: integration.email_address,
            host: integration.imap_host,
            port: integration.imap_port,
            secure: integration.imap_secure,
            username: integration.username,
          };
          return <section className="sinpe-mailbox-entry" key={account.id}>
            <div className="sinpe-mailbox-status">
              <div><strong>{integration.email_address}</strong><span>{account.bank} · {account.sinpe_phone}</span></div>
              <span className={integration.active ? "active-access" : "invitation-status pending"}>{integration.active ? "Activo" : "Pausado"}</span>
              <form action={setSinpeMailboxStatus}>
                <input name="integration_id" type="hidden" value={integration.id} />
                <input name="active" type="hidden" value={String(!integration.active)} />
                <button className="icon-action" title={integration.active ? "Pausar conexión" : "Activar conexión"} type="submit"><Power aria-hidden="true" size={17} /></button>
              </form>
            </div>
            {integration.last_error ? <p className="form-message error">Último intento: {integration.last_error}</p> : null}
            <SinpeMailboxForm values={values} />
          </section>;
        })}
        <SinpeMailboxForm />
      </div>
    </div>
  );
}