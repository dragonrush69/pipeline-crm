"use client";

import { clientPage, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { canChooseSalesContact, getOptions, getSalesPeople } from "@/lib/data";
import { LeadForm } from "../lead-form";

/** F-010. */
async function NewLeadPage() {
  const user = (await getCurrentUser())!;
  if (user.role === "viewer") redirect("/leads");
  const supabase = await createClient();
  const [{ data: companies }, sources, salesPeople] = await Promise.all([
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
    getOptions(supabase, "lead_source"),
    getSalesPeople(supabase, user),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="New lead" subtitle="Someone you might sell to. They start as a Prospect at New." back={{ href: "/leads", label: "Leads" }} />
      <LeadForm
        companies={companies ?? []}
        sources={sources}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={user.fullName ?? user.email}
      />
    </div>
  );
}

export default clientPage(NewLeadPage, "New lead");
