import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { getCurrentMembership } from "@/lib/auth";
import { getCompanyDashboardModules } from "@/lib/dashboard-modules";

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

  return (
    <div className="app-shell">
      <AppSidebar
        companyName={membership.companyName}
        email={membership.email}
        isInternal={membership.isInternal}
        modules={modules}
        role={membership.role}
      />
      <main className="app-content">{children}</main>
    </div>
  );
}
