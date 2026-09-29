import { ArrowUpRight, Check, ScrollText, ShieldCheck, UserRoundCog, UsersRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership, type Role } from "@/lib/auth";

const roleLabels: Record<Role, string> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Manager",
  agent: "Agente",
  viewer: "Lectura",
};

const permissions = [
  { role: "owner" as const, scope: "Control total y administración de empresa" },
  { role: "admin" as const, scope: "Usuarios, configuración y operación" },
  { role: "manager" as const, scope: "Leads, conversaciones y reportes" },
  { role: "agent" as const, scope: "Conversaciones y seguimiento asignado" },
  { role: "viewer" as const, scope: "Consulta sin modificaciones" },
];

export default async function SettingsPage() {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Administración</p>
          <h1>Usuarios y permisos</h1>
          <p>Accesos activos para {membership.companyName}.</p>
        </div>
        <span className="role-pill">
          <ShieldCheck aria-hidden="true" size={17} />
          {roleLabels[membership.role]}
        </span>
      </header>

      <section className="settings-grid">
        <div className="content-panel account-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Tu acceso</p>
              <h2>Cuenta activa</h2>
            </div>
            <UserRoundCog aria-hidden="true" size={23} />
          </div>
          <dl className="account-details">
            <div>
              <dt>Correo</dt>
              <dd>{membership.email}</dd>
            </div>
            <div>
              <dt>Empresa</dt>
              <dd>{membership.companyName}</dd>
            </div>
            <div>
              <dt>Rol</dt>
              <dd>{roleLabels[membership.role]}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd className="active-access">
                <Check aria-hidden="true" size={15} /> Activo
              </dd>
            </div>
          </dl>
        </div>

        <div className="content-panel permission-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Modelo de acceso</p>
              <h2>Roles disponibles</h2>
            </div>
          </div>
          <div className="permission-list">
            {permissions.map(({ role, scope }) => (
              <div
                className={role === membership.role ? "permission-row current" : "permission-row"}
                key={role}
              >
                <strong>{roleLabels[role]}</strong>
                <span>{scope}</span>
                {role === membership.role ? <em>Tu rol</em> : null}
              </div>
            ))}
          </div>
        </div>
      </section>

      {["owner", "admin"].includes(membership.role) ? (
        <div className="settings-access-grid">
          <Link className="settings-access-link" href="/settings/users">
            <span className="metric-icon"><UsersRound aria-hidden="true" size={21} /></span>
            <span><strong>Directorio de usuarios</strong><small>Consulta miembros, roles y estado de acceso.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link>
          <Link className="settings-access-link" href="/settings/audit">
            <span className="metric-icon"><ScrollText aria-hidden="true" size={21} /></span>
            <span><strong>Historial de auditoría</strong><small>Revisa invitaciones y cambios de acceso.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
