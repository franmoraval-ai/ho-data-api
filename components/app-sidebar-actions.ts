"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ACTIVE_COMPANY_COOKIE, getCurrentMembershipContext } from "@/lib/auth";

export async function switchActiveCompany(formData: FormData) {
  const companyId = String(formData.get("company_id") ?? "").trim();
  const membershipContext = await getCurrentMembershipContext();

  if (!membershipContext) {
    redirect("/login");
  }

  const canUseCompany = membershipContext.memberships.some(
    (membership) => membership.companyId === companyId
  );

  if (!canUseCompany) {
    redirect("/dashboard");
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  redirect("/dashboard");
}
