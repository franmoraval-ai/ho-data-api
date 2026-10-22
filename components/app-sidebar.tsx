"use client";

import {
  BriefcaseBusiness,
  BellRing,
  Bot,
  Building2,
  ChartNoAxesCombined,
  Columns3,
  LayoutDashboard,
  Landmark,
  LogOut,
  MessageSquareText,
  PackageCheck,
  RefreshCw,
  Settings,
  ContactRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/app/login/actions";
import { BrandLogo } from "@/components/brand-logo";
import { ModuleIcon } from "@/components/module-icon";
import type { Role } from "@/lib/auth";
import type { DashboardModule } from "@/lib/dashboard-modules";

const internalNavigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/prospects", label: "Prospectos", icon: BriefcaseBusiness },
  { href: "/leads", label: "Pipeline", icon: Columns3 },
  { href: "/clients", label: "Clientes", icon: Building2 },
  { href: "/products", label: "Productos", icon: PackageCheck },
  { href: "/conversations", label: "Conversaciones", icon: MessageSquareText },
  { href: "/contacts", label: "Contactos", icon: ContactRound },
  { href: "/analytics", label: "Analítica", icon: ChartNoAxesCombined },
  { href: "/notifications", label: "Notificaciones", icon: BellRing },
  { href: "/sinpe", label: "SINPE Checker", icon: Landmark },
  {
    href: "/webhooks",
    label: "Operación de bots",
    icon: RefreshCw,
    roles: ["owner", "admin", "manager"] as Role[],
  },
  {
    href: "/settings/assistant",
    label: "Bot de WhatsApp",
    icon: Bot,
    roles: ["owner", "admin"] as Role[],
  },
  { href: "/settings", label: "Ajustes", icon: Settings },
];

const roleLabels: Record<Role, string> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Manager",
  agent: "Agente",
  viewer: "Lectura",
};

type AppSidebarProps = {
  companyName: string;
  email: string;
  isInternal: boolean;
  modules: DashboardModule[];
  newConversationCount: number;
  role: Role;
};

export function AppSidebar({
  companyName,
  email,
  isInternal,
  modules,
  newConversationCount,
  role,
}: AppSidebarProps) {
  const pathname = usePathname();
  const navigation = isInternal
    ? internalNavigation
        .filter(
          (item) => !("roles" in item) || !item.roles || item.roles.includes(role)
        )
        .map((item) => ({ ...item, iconName: null }))
    : [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, iconName: null },
        ...modules.map((module) => ({
          href: module.route,
          label: module.name,
          icon: null,
          iconName: module.icon,
        })),
        ...(["owner", "admin"].includes(role)
          ? [
              { href: "/webhooks", label: "Operación de bots", icon: RefreshCw, iconName: null },
              { href: "/settings/assistant", label: "Bot de WhatsApp", icon: Bot, iconName: null },
            ]
          : []),
        { href: "/sinpe", label: "SINPE Checker", icon: Landmark, iconName: null },
        { href: "/settings", label: "Ajustes", icon: Settings, iconName: null },
      ];

  const nav = (
    <nav className="app-nav" aria-label="Navegación principal">
      {navigation.map(({ href, label, icon: Icon, iconName }) => {
        const active =
          pathname === href ||
          (pathname.startsWith(`${href}/`) &&
            !(href === "/settings" && pathname.startsWith("/settings/assistant")));

        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={active ? "nav-link active" : "nav-link"}
            href={href}
            key={href}
          >
            {Icon ? (
              <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
            ) : (
              <ModuleIcon name={iconName ?? ""} />
            )}
            <span>{label}</span>
            {href === "/conversations" && newConversationCount > 0 ? (
              <span className="nav-notification-badge" aria-label={`${newConversationCount} conversaciones nuevas`}>
                {newConversationCount > 99 ? "99+" : newConversationCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      <aside className="app-sidebar">
        <Link className="sidebar-brand" href="/dashboard">
          <BrandLogo compact inverted />
        </Link>

        <div className="workspace-label">
          <span>Empresa</span>
          <strong>{companyName}</strong>
        </div>

        {nav}

        <div className="sidebar-profile">
          <span className="profile-avatar" aria-hidden="true">
            {email.charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{email}</strong>
            <span>{roleLabels[role]}</span>
          </div>
          <form action={logout}>
            <button className="icon-button" title="Cerrar sesión" type="submit">
              <LogOut aria-hidden="true" size={18} />
              <span className="sr-only">Cerrar sesión</span>
            </button>
          </form>
        </div>
      </aside>

      <header className="mobile-header">
        <Link className="sidebar-brand" href="/dashboard">
          <BrandLogo compact inverted />
        </Link>
        <form action={logout}>
          <button className="icon-button" title="Cerrar sesión" type="submit">
            <LogOut aria-hidden="true" size={19} />
            <span className="sr-only">Cerrar sesión</span>
          </button>
        </form>
      </header>

      <div className="mobile-nav">{nav}</div>
    </>
  );
}
