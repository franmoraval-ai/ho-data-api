import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { getCurrentMembershipContext } from "@/lib/auth";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";
import { createClient } from "@/lib/supabase/server";

type CompanyProductRow = {
  products:
    | { slug: string }
    | Array<{ slug: string }>
    | null;
};

function pickProductSlug(value: CompanyProductRow["products"]): string | null {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation?.slug ?? null;
}

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membershipContext = await getCurrentMembershipContext();

  if (!membershipContext) {
    redirect("/login");
  }

  const membership = membershipContext.current;

  const modules = membership.isInternal
    ? []
    : await getCompanyDashboardModules(membership.companyId);
  const moduleSlugs = new Set(modules.map((module) => module.slug));

  const supabase = await createClient();
  const productRows = membership.isInternal
    ? { data: [] as CompanyProductRow[] }
    : await supabase
        .from("company_products")
        .select("products(slug)")
        .eq("company_id", membership.companyId)
        .eq("status", "active");
  const activeProductSlugs = new Set(
    ((productRows.data ?? []) as CompanyProductRow[])
      .map((row) => pickProductSlug(row.products))
      .filter((slug): slug is string => Boolean(slug))
  );

  const showBotOperations = membership.isInternal
    || moduleSlugs.has("entregas-whatsapp")
    || activeProductSlugs.has("whatsapp-comercial");
  const showWhatsAppAssistant = showBotOperations;
  const showSinpeChecker = membership.isInternal || activeProductSlugs.has("integraciones");

  const { data: configuredWhatsAppNumber } = await supabase
    .from("whatsapp_numbers")
    .select("id")
    .eq("company_id", membership.companyId)
    .eq("active", true)
    .eq("mode", "commercial")
    .not("assistant_id", "is", null)
    .limit(1)
    .maybeSingle();
  let activeConversationQuery = supabase
    .from("conversations")
    .select("id")
    .eq("company_id", membership.companyId)
    .eq("is_active", true);
  if (configuredWhatsAppNumber?.id) {
    activeConversationQuery = activeConversationQuery.eq(
      "whatsapp_number_id",
      configuredWhatsAppNumber.id
    );
  }
  const { data: activeConversations } = await activeConversationQuery.limit(500);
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
        companyId={membership.companyId}
        companyName={membership.companyName}
        companyOptions={membershipContext.memberships}
        email={membership.email}
        isInternal={membership.isInternal}
        modules={modules}
        newConversationCount={newConversationCount}
        role={membership.role}
        showBotOperations={showBotOperations}
        showSinpeChecker={showSinpeChecker}
        showWhatsAppAssistant={showWhatsAppAssistant}
      />
      <main className="app-content">{children}</main>
    </div>
  );
}
