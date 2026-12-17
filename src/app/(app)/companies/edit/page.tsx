"use client";

import { clientPage, notFound, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canChooseSalesContact, canEdit, getOptions, getSalesPeople } from "@/lib/data";
import { CompanyForm } from "../company-form";

async function EditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const { data: company } = await supabase
    .from("companies")
    .select("id, name, website, industry, size_id, address, notes, owner_id, team_id, owner:profiles!companies_owner_id_fkey(full_name, email)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!company) notFound();
  if (!canEdit(user, company)) redirect(`/companies/view?id=${id}`);

  const [sizes, salesPeople] = await Promise.all([getOptions(supabase, "company_size", company.size_id), getSalesPeople(supabase, user)]);
  const owner = company.owner as unknown as { full_name: string | null; email: string } | null;
  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${company.name}`} back={{ href: `/companies/view?id=${id}`, label: company.name }} />
      <CompanyForm
        company={company}
        sizes={sizes}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={owner?.full_name ?? owner?.email ?? "Unknown"}
        cancelHref={`/companies/view?id=${id}`}
      />
    </div>
  );
}

export default clientPage(EditCompanyPage, "Edit company");
