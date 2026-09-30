import { BellRing, Mail } from "lucide-react";
import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { DeleteNotificationButton } from "./delete-notification-button";

export default async function NotificationsPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.isInternal) redirect("/dashboard");

  const supabase = await createClient();
  const { data: notifications } = await supabase
    .from("notifications")
    .select("id, channel, destination, status, message, sent_at")
    .eq("company_id", membership.companyId)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .limit(100);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Alertas comerciales</p><h1>Notificaciones</h1><p>Historial de alertas enviadas por HO Data.</p></div>
        <span className="record-count">{notifications?.length ?? 0} registros</span>
      </header>
      <section className="data-panel">
        {notifications?.length ? <div className="notification-list">
          {notifications.map((notification) => (
            <article key={notification.id}>
              <span className="row-icon">{notification.channel === "email" ? <Mail aria-hidden="true" size={18} /> : <BellRing aria-hidden="true" size={18} />}</span>
              <div><strong>{notification.destination}</strong><p>{notification.message}</p></div>
              <span className={notification.status === "sent" ? "status-dot active" : "status-dot"}>{notification.status}</span>
              <time dateTime={notification.sent_at ?? undefined}>{notification.sent_at ? new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notification.sent_at)) : "Pendiente"}</time>
              {canManageUsers(membership.role) ? <DeleteNotificationButton notificationId={notification.id} /> : null}
            </article>
          ))}
        </div> : <div className="empty-state"><BellRing aria-hidden="true" size={28} /><h2>No hay notificaciones</h2><p>Las alertas comerciales aparecerán aquí.</p></div>}
      </section>
    </div>
  );
}