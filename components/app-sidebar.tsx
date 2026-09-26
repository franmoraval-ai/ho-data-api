"use client";

import {
  Columns3,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/app/login/actions";
import { BrandLogo } from "@/components/brand-logo";
import type { Role } from "@/lib/auth";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Columns3 },
  { href: "/conversations", label: "Conversaciones", icon: MessageSquareText },
  { href: "/contacts", label: "Contactos", icon: Users },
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
  role: Role;
};

export function AppSidebar({ companyName, email, role }: AppSidebarProps) {
  const pathname = usePathname();

  const nav = (
    <nav className="app-nav" aria-label="Navegación principal">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={active ? "nav-link active" : "nav-link"}
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
            <span>{label}</span>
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
