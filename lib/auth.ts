import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import {
  applicationRoles,
  canManageClientPortfolio,
  type ApplicationRole,
} from "@/lib/permissions";

export const roles = applicationRoles;
export const ACTIVE_COMPANY_COOKIE = "ho_active_company_id";

export type Role = ApplicationRole;

export type Membership = {
  userId: string;
  email: string;
  companyId: string;
  companyName: string;
  role: Role;
  isInternal: boolean;
};

export type MembershipOption = Pick<
  Membership,
  "companyId" | "companyName" | "role" | "isInternal"
>;

export type MembershipContext = {
  current: Membership;
  memberships: MembershipOption[];
};

type MembershipRow = {
  company_id: string;
  role: Role;
  companies:
    | { name: string; is_internal: boolean }
    | Array<{ name: string; is_internal: boolean }>
    | null;
};

function toMembership(
  row: MembershipRow,
  userId: string,
  email: string
): Membership | null {
  const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;

  if (!company?.name) {
    return null;
  }

  if (!roles.includes(row.role)) {
    return null;
  }

  return {
    userId,
    email,
    companyId: row.company_id,
    companyName: company.name,
    role: row.role,
    isInternal: company.is_internal,
  };
}

function pickMembership(
  memberships: Membership[],
  preferredCompanyId?: string
): Membership {
  return (
    memberships.find((item) => item.companyId === preferredCompanyId) ??
    memberships.find((item) => item.isInternal) ??
    memberships[0]
  );
}

async function fetchMembershipsForUser(
  supabase: SupabaseClient,
  userId: string,
  email: string
): Promise<Membership[] | null> {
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

  const memberships = (data as MembershipRow[])
    .map((row) => toMembership(row, userId, email))
    .filter((item): item is Membership => item !== null);

  memberships.sort((left, right) => {
    if (left.isInternal !== right.isInternal) {
      return left.isInternal ? -1 : 1;
    }
    return left.companyName.localeCompare(right.companyName, "es", {
      sensitivity: "base",
    });
  });

  if (!memberships.length) {
    console.warn("Membership authorization failed", {
      reason: "invalid_memberships",
    });
    return null;
  }

  return memberships;
}

export function canManageClients(membership: Membership): boolean {
  return canManageClientPortfolio(membership.role, membership.isInternal);
}

export async function getMembershipForUser(
  supabase: SupabaseClient,
  userId: string,
  email: string,
  preferredCompanyId?: string
): Promise<Membership | null> {
  const memberships = await fetchMembershipsForUser(supabase, userId, email);
  if (!memberships) return null;

  return pickMembership(memberships, preferredCompanyId);
}

export const getCurrentMembershipContext = cache(
  async (): Promise<MembershipContext | null> => {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();
    const claims = claimsData?.claims;

    if (claimsError || !claims?.sub) {
      return null;
    }

    const email = typeof claims.email === "string" ? claims.email : "";
    const memberships = await fetchMembershipsForUser(supabase, claims.sub, email);
    if (!memberships) return null;

    const cookieStore = await cookies();
    const preferredCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value;
    const current = pickMembership(memberships, preferredCompanyId);

    return {
      current,
      memberships: memberships.map(({ companyId, companyName, role, isInternal }) => ({
        companyId,
        companyName,
        role,
        isInternal,
      })),
    };
  }
);

export const getCurrentMembership = cache(async (): Promise<Membership | null> => {
  const context = await getCurrentMembershipContext();
  return context?.current ?? null;
});
