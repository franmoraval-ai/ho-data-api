import { ArrowUpRight, Bot, Check, Landmark, LayoutDashboard, ScrollText, ShieldCheck, UserRoundCog, UsersRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMembership, type Role } from "@/lib/auth";
import { canManageClientPortfolio } from "@/lib/permissions";
import { CompanyNameForm } from "./company-name-form";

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
  const canManageCatalog = canManageClientPortfolio(membership.role, membership.isInternal);
  const canManageAccess = ["owner", "admin"].includes(membership.role);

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
              <dd>{canManageAccess ? <CompanyNameForm currentName={membership.companyName} /> : membership.companyName}</dd>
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

      {canManageAccess || canManageCatalog ? (
        <div className="settings-access-grid">
          {canManageAccess && !membership.isInternal ? <Link className="settings-access-link" href="/settings/assistant">
            <span className="metric-icon"><Bot aria-hidden="true" size={21} /></span>
            <span><strong>Asistente de WhatsApp</strong><small>Enciende, apaga y configura las respuestas del bot.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link> : null}
          {canManageAccess ? <Link className="settings-access-link" href="/settings/users">
            <span className="metric-icon"><UsersRound aria-hidden="true" size={21} /></span>
            <span><strong>Directorio de usuarios</strong><small>Consulta miembros, roles y estado de acceso.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link> : null}
          {canManageAccess ? <Link className="settings-access-link" href="/settings/audit">
            <span className="metric-icon"><ScrollText aria-hidden="true" size={21} /></span>
            <span><strong>Historial de auditoría</strong><small>Revisa invitaciones y cambios de acceso.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link> : null}
          {["owner", "admin", "manager"].includes(membership.role) ? <Link className="settings-access-link" href="/settings/sinpe">
            <span className="metric-icon"><Landmark aria-hidden="true" size={21} /></span>
            <span><strong>Correos SINPE</strong><small>Conecta el buzón que recibe comprobantes.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link> : null}
          {canManageCatalog ? <Link className="settings-access-link" href="/settings/modules">
            <span className="metric-icon"><LayoutDashboard aria-hidden="true" size={21} /></span>
            <span><strong>Catálogo de módulos</strong><small>Controla su disponibilidad global.</small></span>
            <ArrowUpRight aria-hidden="true" size={18} />
          </Link> : null}
        </div>
      ) : null}
    </div>
  );
}
