import { ScrollText, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership, type Role } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

type AuditSnapshot = {
  role: Role | null;
  active: boolean | null;
};

type AuditEvent = {
  id: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: {
    before?: AuditSnapshot;
    after?: AuditSnapshot;
    previous_lifecycle?: string;
    lifecycle?: string;
  };
  created_at: string;
};

type DirectoryMember = {
  user_id: string;
  email: string;
  display_name: string | null;
};

const actionLabels: Record<string, string> = {
  "company_member.upserted": "Acceso configurado",
  "company_member.access_updated": "Acceso actualizado",
  "lead.archived": "Oportunidad archivada",
  "lead.restored": "Oportunidad restaurada",
  "contact.archived": "Contacto archivado",
  "contact.restored": "Contacto restaurado",
  "contact.deleted": "Contacto eliminado definitivamente",
  "conversation.closed": "Conversación cerrada",
  "company.lifecycle_updated": "Estado de cliente actualizado",
  "notification.deleted": "Notificación eliminada",
};

const roleLabels: Partial<Record<Role, string>> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Manager",
  agent: "Agente",
  viewer: "Lectura",
};

function memberLabel(member: DirectoryMember | undefined, userId: string | null) {
  if (!userId) return "Recurso eliminado";
  return member?.display_name || member?.email || userId.slice(0, 8);
}

function accessLabel(snapshot: AuditSnapshot | undefined) {
  if (!snapshot?.role) return "Sin acceso previo";
  return `${roleLabels[snapshot.role] ?? snapshot.role} · ${snapshot.active ? "Activo" : "Inactivo"}`;
}

function resourceLabel(event: AuditEvent, member: DirectoryMember | undefined) {
  if (event.resource_type === "company_member") {
    return memberLabel(member, event.resource_id);
  }
  if (!event.resource_id) return "Recurso eliminado";
  const resourceNames: Record<string, string> = {
    contact: "Contacto",
    conversation: "Conversación",
    company: "Empresa",
    lead: "Oportunidad",
    notification: "Notificación",
  };
  const resourceName = resourceNames[event.resource_type] ?? "Recurso";
  return `${resourceName} ${event.resource_id.slice(0, 8)}`;
}

function changeLabel(event: AuditEvent) {
  if (event.action === "contact.deleted") {
    return { before: "Archivado", after: "Eliminado definitivamente" };
  }
  if (event.action === "notification.deleted") {
    return { before: "Registrada", after: "Eliminada definitivamente" };
  }
  if (event.action === "company.lifecycle_updated") {
    const lifecycleLabels: Record<string, string> = {
      customer: "Cliente activo",
      paused: "Pausado",
      churned: "Finalizado",
    };
    return {
      before: lifecycleLabels[event.details.previous_lifecycle ?? ""] ?? "Estado anterior",
      after: lifecycleLabels[event.details.lifecycle ?? ""] ?? "Estado actualizado",
    };
  }
  if (event.action === "lead.archived" || event.action === "contact.archived") {
    return { before: "Activa", after: "Archivada" };
  }
  if (event.action === "lead.restored" || event.action === "contact.restored") {
    return { before: "Archivada", after: "Activa" };
  }
  if (event.action === "conversation.closed") {
    return { before: "Activa", after: "Cerrada" };
  }
  return {
    before: accessLabel(event.details.before),
    after: accessLabel(event.details.after),
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function AuditPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!canManageUsers(membership.role)) redirect("/settings");

  const supabase = await createClient();
  const [{ data: auditData, error }, { data: directoryData }] = await Promise.all([
    supabase
      .from("audit_events")
      .select("id, actor_id, action, resource_type, resource_id, details, created_at")
      .eq("company_id", membership.companyId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.rpc("get_company_member_directory", {
      target_company_id: membership.companyId,
    }),
  ]);

  const events = (auditData ?? []) as AuditEvent[];
  const members = (directoryData ?? []) as DirectoryMember[];
  const memberById = new Map(members.map((member) => [member.user_id, member]));

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Seguridad empresarial</p>
          <h1>Historial de auditoría</h1>
          <p>Cambios administrativos y comerciales de {membership.companyName}.</p>
        </div>
        <span className="role-pill"><ShieldCheck aria-hidden="true" size={17} />Solo administradores</span>
      </header>

      <section className="data-panel">
        {error ? (
          <div className="empty-state"><ScrollText aria-hidden="true" size={28} /><h2>No se pudo cargar el historial</h2><p>Verifica tu acceso y vuelve a intentarlo.</p></div>
        ) : events.length ? (
          <div className="table-scroll">
            <table className="data-table audit-table">
              <thead><tr><th>Acción</th><th>Responsable</th><th>Recurso afectado</th><th>Cambio</th><th>Fecha</th></tr></thead>
              <tbody>
                {events.map((event) => {
                  const change = changeLabel(event);
                  return <tr key={event.id}>
                    <td><strong>{actionLabels[event.action] ?? event.action}</strong></td>
                    <td>{memberLabel(memberById.get(event.actor_id), event.actor_id)}</td>
                    <td>{resourceLabel(event, memberById.get(event.resource_id ?? ""))}</td>
                    <td className="audit-change"><span>{change.before}</span><strong>{change.after}</strong></td>
                    <td><time dateTime={event.created_at}>{formatDate(event.created_at)}</time></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><ScrollText aria-hidden="true" size={28} /><h2>Aún no hay eventos</h2><p>Las próximas invitaciones y modificaciones de acceso aparecerán aquí.</p></div>
        )}
      </section>
    </div>
  );
}