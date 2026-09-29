import { ArrowLeft, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getCurrentMembership } from "@/lib/auth";
import { hasCompanyDashboardModule } from "@/lib/dashboard-modules";
import { canManageHr } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

import { DocumentManager, type HrDocument } from "./document-manager";
import { PersonProfileForm, type HrPersonProfile } from "./person-profile-form";

export default async function HrPersonPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");

  const { slug, id } = await params;
  if (
    slug !== "hr" ||
    membership.isInternal ||
    !canManageHr(membership.role) ||
    !(await hasCompanyDashboardModule(membership.companyId, "rrhh"))
  ) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data: person } = await supabase
    .from("hr_people")
    .select("id, full_name, person_type, employee_code, email, phone, position, department, status, hired_at")
    .eq("id", id)
    .eq("company_id", membership.companyId)
    .maybeSingle();

  if (!person) notFound();

  const { data: documentRows, error: documentError } = await supabase
    .from("hr_documents")
    .select("id, document_type, file_name, storage_path, size_bytes, created_at")
    .eq("person_id", person.id)
    .eq("company_id", membership.companyId)
    .order("created_at", { ascending: false });

  if (documentError) {
    console.error("HR document lookup failed", {
      code: documentError.code,
      message: documentError.message,
    });
  }

  const documents = await Promise.all(
    (documentRows ?? []).map(async (document) => {
      const { data } = await supabase.storage
        .from("hr-documents")
        .createSignedUrl(document.storage_path, 600);
      return { ...document, download_url: data?.signedUrl ?? null };
    })
  );

  return (
    <div className="page-stack">
      <Link className="back-link" href="/modules/hr"><ArrowLeft aria-hidden="true" size={16} />Volver a RRHH</Link>
      <header className="page-header module-page-header">
        <div><p className="eyebrow">Expediente de persona</p><h1>{person.full_name}</h1><p>Edita identidad laboral, contacto y estado del expediente.</p></div>
        <span className="module-page-icon"><UserRoundCog aria-hidden="true" size={24} /></span>
      </header>
      <PersonProfileForm person={person as HrPersonProfile} />
      <DocumentManager documents={documents as HrDocument[]} personId={person.id} />
    </div>
  );
}