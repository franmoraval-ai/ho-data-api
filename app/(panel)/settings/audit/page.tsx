import { ScrollText, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership, type Role } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { AuditHistory, type AuditHistoryItem } from "./audit-history";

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
    previous_active?: boolean;
    active?: boolean;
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
  "company.created": "Cliente creado",
  "company.profile_updated": "Ficha de cliente actualizada",
  "notification.deleted": "Notificación eliminada",
  "whatsapp_number.upserted": "Número de WhatsApp guardado",
  "whatsapp_integration.key_rotated": "Credencial de integración rotada",
  "whatsapp_integration.activated": "Integración activada",
  "whatsapp_integration.revoked": "Integración revocada",
  "product.status_updated": "Estado de producto actualizado",
  "company_products.configured": "Suscripciones configuradas",
  "dashboard_module.status_updated": "Estado de módulo actualizado",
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
    whatsapp_number: "Número de WhatsApp",
    product: "Producto",
    dashboard_module: "Módulo",
  };
  const resourceName = resourceNames[event.resource_type] ?? "Recurso";
  return `${resourceName} ${event.resource_id.slice(0, 8)}`;
}

function changeLabel(event: AuditEvent) {
  const fixedChanges: Record<string, { before: string; after: string }> = {
    "company.created": { before: "No existía", after: "Cliente creado" },
    "company.profile_updated": { before: "Datos anteriores", after: "Ficha actualizada" },
    "whatsapp_number.upserted": { before: "Configuración anterior", after: "Número guardado" },
    "whatsapp_integration.key_rotated": { before: "Credencial anterior", after: "Credencial rotada" },
    "whatsapp_integration.activated": { before: "Inactiva", after: "Activa" },
    "whatsapp_integration.revoked": { before: "Activa", after: "Revocada" },
    "company_products.configured": { before: "Configuración anterior", after: "Suscripciones actualizadas" },
  };
  if (fixedChanges[event.action]) return fixedChanges[event.action];
  if (event.action === "contact.deleted") {
    return { before: "Archivado", after: "Eliminado definitivamente" };
  }
  if (event.action === "notification.deleted") {
    return { before: "Registrada", after: "Eliminada definitivamente" };
  }
  if (event.action === "product.status_updated") {
    return {
      before: event.details.previous_active ? "Activo" : "Inactivo",
      after: event.details.active ? "Activo" : "Inactivo",
    };
  }
  if (event.action === "dashboard_module.status_updated") {
    return {
      before: event.details.previous_active ? "Activo" : "Inactivo",
      after: event.details.active ? "Activo" : "Inactivo",
    };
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
  const history = events.map((event) => {
    const change = changeLabel(event);
    return {
      id: event.id,
      action: actionLabels[event.action] ?? event.action,
      actor: memberLabel(memberById.get(event.actor_id), event.actor_id),
      resource: resourceLabel(event, memberById.get(event.resource_id ?? "")),
      resourceType: event.resource_type,
      before: change.before,
      after: change.after,
      createdAt: event.created_at,
    } satisfies AuditHistoryItem;
  });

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

      {error ? (
        <section className="data-panel">
          <div className="empty-state"><ScrollText aria-hidden="true" size={28} /><h2>No se pudo cargar el historial</h2><p>Verifica tu acceso y vuelve a intentarlo.</p></div>
        </section>
      ) : events.length ? <AuditHistory events={history} /> : (
        <section className="data-panel">
          <div className="empty-state"><ScrollText aria-hidden="true" size={28} /><h2>Aún no hay eventos</h2><p>Las próximas invitaciones y modificaciones de acceso aparecerán aquí.</p></div>
        </section>
      )}
    </div>
  );
}