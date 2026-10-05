import { Archive, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { ContactDirectory, type ContactDirectoryItem } from "./contact-directory";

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

      <ContactDirectory archived={showArchived} canDelete={canManageUsers(membership.role)} contacts={(contacts ?? []) as ContactDirectoryItem[]} />
    </div>
  );
}
