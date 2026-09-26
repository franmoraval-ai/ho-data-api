import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export const roles = [
  "owner",
  "admin",
  "manager",
  "agent",
  "viewer",
] as const;

export type Role = (typeof roles)[number];

export type Membership = {
  userId: string;
  email: string;
  companyId: string;
  companyName: string;
  role: Role;
};

type MembershipRow = {
  company_id: string;
  role: Role;
  companies: { name: string } | Array<{ name: string }> | null;
};

export async function getMembershipForUser(
  supabase: SupabaseClient,
  userId: string,
  email: string
): Promise<Membership | null> {
  const { data, error } = await supabase
    .from("company_members")
    .select("company_id, role, companies(name)")
    .eq("user_id", userId)
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Membership lookup failed", {
      code: error.code,
      message: error.message,
    });
    return null;
  }

  if (!data) {
    console.warn("Membership authorization failed", {
      reason: "membership_not_visible",
    });
    return null;
  }

  const membership = data as MembershipRow;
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
