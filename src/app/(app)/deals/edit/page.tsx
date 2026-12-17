"use client";

import { clientPage, notFound, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canChooseSalesContact, canEdit, getSalesPeople } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { DealForm } from "../deal-form";

async function EditDealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("deals")
    .select("id, name, value, company_id, contact_id, expected_close_date, close_confidence, owner_id, team_id, notes, owner:profiles!deals_owner_id_fkey(full_name, email)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!d) notFound();
  if (!canEdit(user, d)) redirect(`/deals/view?id=${id}`);
  const [{ data: companies }, { data: contacts }, salesPeople] = await Promise.all([
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
    supabase.from("contacts").select("id, first_name, last_name, company_id").is("deleted_at", null).not("company_id", "is", null).order("first_name").limit(2000),
    getSalesPeople(supabase, user),
  ]);
  const owner = d.owner as unknown as { full_name: string | null; email: string } | null;
  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${d.name}`} back={{ href: `/deals/view?id=${id}`, label: d.name }} />
      <DealForm
        deal={{ ...d, value: Number(d.value) }}
        companies={companies ?? []}
        contacts={(contacts ?? []).map((c) => ({ id: c.id, name: personName(c), company_id: c.company_id }))}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={owner?.full_name ?? owner?.email ?? "—"}
        cancelHref={`/deals/view?id=${id}`}
      />
    </div>
  );
}

export default clientPage(EditDealPage, "Edit deal");
