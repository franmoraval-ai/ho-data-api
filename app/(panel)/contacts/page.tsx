import { Archive, ArrowLeft, ContactRound, RotateCcw } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { DeleteContactButton } from "./delete-contact-button";
import { setContactArchived } from "./actions";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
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

  const showArchived = (await searchParams).archived === "true";

  const supabase = await createClient();
  let contactsQuery = supabase
    .from("contacts")
    .select("id, name, phone_number, updated_at")
    .eq("company_id", membership.companyId)
    .order("updated_at", { ascending: false })
    .limit(100);
  contactsQuery = showArchived
    ? contactsQuery.not("archived_at", "is", null)
    : contactsQuery.is("archived_at", null);
  const { data: contacts } = await contactsQuery;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Directorio</p>
          <h1>{showArchived ? "Contactos archivados" : "Contactos"}</h1>
          <p>{showArchived ? "Personas fuera del directorio activo que pueden restaurarse." : `Personas vinculadas a ${membership.companyName}.`}</p>
        </div>
        <div className="page-header-actions">
          <span className="record-count">{contacts?.length ?? 0} contactos</span>
          <Link className="archive-toggle" href={showArchived ? "/contacts" : "/contacts?archived=true"}>{showArchived ? <ArrowLeft aria-hidden="true" size={15} /> : <Archive aria-hidden="true" size={15} />}{showArchived ? "Volver al directorio" : "Ver archivados"}</Link>
        </div>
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
                <div className="contact-row-actions">
                  <form action={setContactArchived}>
                    <input name="contact_id" type="hidden" value={contact.id} />
                    <input name="archived" type="hidden" value={String(!showArchived)} />
                    <button className="icon-action danger" title={showArchived ? "Restaurar contacto" : "Archivar contacto"} type="submit">{showArchived ? <RotateCcw aria-hidden="true" size={16} /> : <Archive aria-hidden="true" size={16} />}<span className="sr-only">{showArchived ? "Restaurar contacto" : "Archivar contacto"}</span></button>
                  </form>
                  {showArchived && canManageUsers(membership.role) ? <DeleteContactButton contactId={contact.id} /> : null}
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
