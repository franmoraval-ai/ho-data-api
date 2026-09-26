import { redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";

export default async function Home() {
  const membership = await getCurrentMembership();
  redirect(membership ? "/dashboard" : "/login");
}
