"use client";

import { clientPage, notFound, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canChooseSalesContact, canEdit, getSalesPeople } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { suggestDealName } from "@/lib/domain/pipeline";
import { DealForm, OpenDealForm } from "../deal-form";

/** F-031 (new deal, optionally for a company) and F-012 (open a deal from a qualified lead). */
async function NewDealPage({ searchParams }: { searchParams: Promise<{ company?: string; lead?: string }> }) {
  const user = (await getCurrentUser())!;
  if (user.role === "viewer") redirect("/deals");
  const { company, lead } = await searchParams;
  const supabase = await createClient();
  const [{ data: companies }, salesPeople] = await Promise.all([
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
    getSalesPeople(supabase, user),
  ]);

  if (lead) {
    if (!UUID.test(lead)) notFound();
    const { data: l } = await supabase
      .from("contacts")
      .select("id, first_name, last_name, lead_status, owner_id, team_id, owner:profiles!contacts_owner_id_fkey(full_name, email), company:companies!contacts_company_id_fkey(id, name)")
      .eq("id", lead)
      .is("deleted_at", null)
      .maybeSingle();
    if (!l) notFound();
    if (l.lead_status !== "qualified" || !canEdit(user, l)) redirect(`/contacts/view?id=${l.id}`);
    const leadCompany = l.company as unknown as { id: string; name: string } | null;
    const owner = l.owner as unknown as { full_name: string | null; email: string } | null;
    return (
      <div className="space-y-6">
        <PageHeader title="Open a deal" subtitle={`from ${personName(l)}`} back={{ href: `/contacts/view?id=${l.id}`, label: personName(l) }} />
        <OpenDealForm
          lead={{ id: l.id, name: personName(l), company: leadCompany }}
          defaultName={suggestDealName(leadCompany?.name, personName(l))}
          companies={companies ?? []}
          salesPeople={salesPeople}
          chooseSalesContact={canChooseSalesContact(user)}
          currentSalesContact={owner?.full_name ?? owner?.email ?? user.fullName ?? user.email}
          ownerId={l.owner_id}
        />
      </div>
    );
  }

  const { data: contacts } = await supabase.from("contacts").select("id, first_name, last_name, company_id").is("deleted_at", null).not("company_id", "is", null).order("first_name").limit(2000);
  const fromCompany = company && UUID.test(company) ? (companies ?? []).find((c) => c.id === company) : undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title="New deal"
        subtitle={fromCompany ? `for ${fromCompany.name}` : undefined}
        back={fromCompany ? { href: `/companies/view?id=${fromCompany.id}`, label: fromCompany.name } : { href: "/deals", label: "Deals" }}
      />
      <DealForm
        deal={{ company_id: fromCompany?.id }}
        companies={companies ?? []}
        contacts={(contacts ?? []).map((c) => ({ id: c.id, name: personName(c), company_id: c.company_id }))}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={user.fullName ?? user.email}
        cancelHref={fromCompany ? `/companies/view?id=${fromCompany.id}` : "/deals"}
      />
    </div>
  );
}

export default clientPage(NewDealPage, "New deal");
