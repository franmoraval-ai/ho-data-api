import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { canManageUsers } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { NotificationHistory, type NotificationHistoryItem } from "./notification-history";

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
      <NotificationHistory canDelete={canManageUsers(membership.role)} notifications={(notifications ?? []) as NotificationHistoryItem[]} />
    </div>
  );
}