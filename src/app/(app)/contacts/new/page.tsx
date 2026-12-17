"use client";

import { clientPage, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canChooseSalesContact, getOptions, getSalesPeople } from "@/lib/data";
import { ContactForm } from "../contact-form";

async function NewContactPage({ searchParams }: { searchParams: Promise<{ company?: string }> }) {
  const user = (await getCurrentUser())!;
  if (user.role === "viewer") redirect("/contacts");
  const { company } = await searchParams;
  const supabase = await createClient();
  const [{ data: companies }, sources, salesPeople] = await Promise.all([
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
    getOptions(supabase, "lead_source"),
    getSalesPeople(supabase, user),
  ]);
  const fromCompany = company && UUID.test(company) ? (companies ?? []).find((c) => c.id === company) : undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title="New contact"
        subtitle={fromCompany ? `for ${fromCompany.name}` : undefined}
        back={fromCompany ? { href: `/companies/view?id=${fromCompany.id}#contacts`, label: fromCompany.name } : { href: "/contacts", label: "Contacts" }}
      />
      <ContactForm
        contact={{ company_id: fromCompany?.id }}
        companies={companies ?? []}
        sources={sources}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={user.fullName ?? user.email}
        returnToCompany={!!fromCompany}
        cancelHref={fromCompany ? `/companies/view?id=${fromCompany.id}#contacts` : "/contacts"}
      />
    </div>
  );
}

export default clientPage(NewContactPage, "New contact");
