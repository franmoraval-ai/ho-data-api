import { ContactRound } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

export default async function ContactsPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  if (
    !membership.isInternal &&
    !(await hasCompanyDashboardModule(membership.companyId, "crm"))
  ) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data: contacts } = await supabase
    .from("contacts")
    .select("id, name, phone_number, updated_at")
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(100);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Directorio</p>
          <h1>Contactos</h1>
          <p>Personas vinculadas a {membership.companyName}.</p>
        </div>
        <span className="record-count">{contacts?.length ?? 0} contactos</span>
      </header>

      <section className="data-panel">
        {contacts?.length ? (
          <div className="contact-grid">
            {contacts.map((contact) => (
              <article className="contact-row" key={contact.id}>
                <span className="contact-avatar" aria-hidden="true">
                  {(contact.name ?? contact.phone_number ?? "C").charAt(0).toUpperCase()}
                </span>
                <div>
                  <strong>{contact.name ?? "Sin nombre"}</strong>
                  <span>{contact.phone_number ?? "Sin teléfono"}</span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <ContactRound aria-hidden="true" size={28} />
            <h2>No hay contactos</h2>
            <p>Los contactos de WhatsApp aparecerán aquí.</p>
          </div>
        )}
      </section>
    </div>
  );
}
