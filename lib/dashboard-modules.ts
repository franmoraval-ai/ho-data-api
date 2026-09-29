import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type DashboardModule = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  route: string;
  position: number;
  config: Record<string, unknown>;
};

type CompanyModuleRow = {
  position: number;
  config: Record<string, unknown>;
  dashboard_modules:
    | {
        id: string;
        name: string;
        slug: string;
        description: string | null;
        icon: string;
        route: string;
        active: boolean;
      }
    | Array<{
        id: string;
        name: string;
        slug: string;
        description: string | null;
        icon: string;
        route: string;
        active: boolean;
      }>
    | null;
};

export const getCompanyDashboardModules = cache(
  async (companyId: string): Promise<DashboardModule[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("company_dashboard_modules")
      .select(
        "position, config, dashboard_modules(id, name, slug, description, icon, route, active)"
      )
      .eq("company_id", companyId)
      .eq("enabled", true)
      .order("position");

    if (error) {
      console.error("Dashboard module lookup failed", {
        code: error.code,
        message: error.message,
      });
      return [];
    }

    return ((data ?? []) as CompanyModuleRow[]).flatMap((row) => {
      const dashboardModule = Array.isArray(row.dashboard_modules)
        ? row.dashboard_modules[0]
        : row.dashboard_modules;

      if (!dashboardModule?.active) {
        return [];
      }

      return [{
        id: dashboardModule.id,
        name: dashboardModule.name,
        slug: dashboardModule.slug,
        description: dashboardModule.description,
        icon: dashboardModule.icon,
        route: dashboardModule.route,
        position: row.position,
        config: row.config,
      }];
    });
  }
);

export async function hasCompanyDashboardRoute(
  companyId: string,
  route: string
): Promise<boolean> {
  const modules = await getCompanyDashboardModules(companyId);
  return modules.some((dashboardModule) => dashboardModule.route === route);
}

export async function hasCompanyDashboardModule(
  companyId: string,
  slug: string
): Promise<boolean> {
  const modules = await getCompanyDashboardModules(companyId);
  return modules.some((dashboardModule) => dashboardModule.slug === slug);
}