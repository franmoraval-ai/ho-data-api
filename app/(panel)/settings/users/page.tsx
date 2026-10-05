import { ShieldCheck, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canManageUsers } from "@/lib/permissions";
import { UserManagement, type ManagedUser } from "./user-management";

type MemberDirectoryRow = {
  user_id: string;
  email: string;
  display_name: string | null;
  role: Role;
  active: boolean;
  email_confirmed: boolean;
};

export default async function UsersPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageUsers(membership.role)) redirect("/settings");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_company_member_directory", {
    target_company_id: membership.companyId,
  });
  const members = (data ?? []) as MemberDirectoryRow[];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Acceso empresarial</p>
          <h1>Usuarios</h1>
          <p>Miembros y roles activos de {membership.companyName}.</p>
        </div>
        <span className="role-pill"><ShieldCheck aria-hidden="true" size={17} />Acceso protegido</span>
      </header>

      {error ? (
        <section className="data-panel">
          <div className="empty-state"><UsersRound aria-hidden="true" size={28} /><h2>No se pudo cargar el directorio</h2><p>Verifica tu rol y vuelve a intentarlo.</p></div>
        </section>
      ) : members.length ? (
        <UserManagement members={members as ManagedUser[]} />
      ) : (
        <section className="data-panel">
          <div className="empty-state"><UsersRound aria-hidden="true" size={28} /><h2>No hay usuarios visibles</h2><p>Los miembros de la empresa aparecerán aquí.</p></div>
        </section>
      )}
    </div>
  );
}