import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { getCurrentMembership } from "@/lib/auth";

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membership = await getCurrentMembership();

  if (!membership) {
    redirect("/login");
  }

  return (
    <div className="app-shell">
      <AppSidebar
        companyName={membership.companyName}
        email={membership.email}
        role={membership.role}
      />
      <main className="app-content">{children}</main>
    </div>
  );
}
