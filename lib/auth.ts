import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import {
  applicationRoles,
  canManageClientPortfolio,
  type ApplicationRole,
} from "@/lib/permissions";

export const roles = applicationRoles;

export type Role = ApplicationRole;

export type Membership = {
  userId: string;
  email: string;
  companyId: string;
  companyName: string;
  role: Role;
  isInternal: boolean;
};

type MembershipRow = {
  company_id: string;
  role: Role;
  companies:
    | { name: string; is_internal: boolean }
    | Array<{ name: string; is_internal: boolean }>
    | null;
};

export function canManageClients(membership: Membership): boolean {
  return canManageClientPortfolio(membership.role, membership.isInternal);
}

export async function getMembershipForUser(
  supabase: SupabaseClient,
  userId: string,
  email: string
): Promise<Membership | null> {
  const { data, error } = await supabase
    .from("company_members")
    .select("company_id, role, companies(name, is_internal)")
    .eq("user_id", userId)
    .eq("active", true);

  if (error) {
    console.error("Membership lookup failed", {
      code: error.code,
      message: error.message,
    });
    return null;
  }

  if (!data?.length) {
    console.warn("Membership authorization failed", {
      reason: "membership_not_visible",
    });
    return null;
  }

  const memberships = data as MembershipRow[];
  const membership = memberships.find((row) => {
    const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
    return company?.is_internal;
  }) ?? memberships[0];
  const company = Array.isArray(membership.companies)
    ? membership.companies[0]
    : membership.companies;

  if (!company?.name) {
    console.warn("Membership authorization failed", {
      reason: "company_not_visible",
    });
    return null;
  }

  if (!roles.includes(membership.role)) {
    console.warn("Membership authorization failed", {
      reason: "invalid_role",
    });
    return null;
  }

  return {
    userId,
    email,
    companyId: membership.company_id,
    companyName: company.name,
    role: membership.role,
    isInternal: company.is_internal,
  };
}

export const getCurrentMembership = cache(async (): Promise<Membership | null> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  const claims = claimsData?.claims;

  if (claimsError || !claims?.sub) {
    return null;
  }

  return getMembershipForUser(
    supabase,
    claims.sub,
    typeof claims.email === "string" ? claims.email : ""
  );
});
