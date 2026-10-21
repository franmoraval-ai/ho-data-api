import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { getCurrentMembership } from "@/lib/auth";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  const modules = membership.isInternal
    ? []
    : await getCompanyDashboardModules(membership.companyId);

  const supabase = await createClient();
  const { data: activeConversations } = await supabase
    .from("conversations")
    .select("id")
    .eq("company_id", membership.companyId)
    .eq("is_active", true)
    .limit(500);
  const activeConversationIds = (activeConversations ?? []).map((conversation) => conversation.id);
  const { data: attentionRows } = activeConversationIds.length
    ? await supabase.rpc("get_conversation_attention", {
        target_company_id: membership.companyId,
        target_conversation_ids: activeConversationIds,
      })
    : { data: [] };
  const newConversationCount = (attentionRows ?? []).filter(
    (item: { last_direction?: string }) => item.last_direction === "inbound"
  ).length;

  return (
    <div className="app-shell">
      <AppSidebar
        companyName={membership.companyName}
        email={membership.email}
        isInternal={membership.isInternal}
        modules={modules}
        newConversationCount={newConversationCount}
        role={membership.role}
      />
      <main className="app-content">{children}</main>
    </div>
  );
}
