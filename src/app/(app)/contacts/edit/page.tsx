"use client";

import { clientPage, notFound, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canChooseSalesContact, canEdit, getOptions, getSalesPeople } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { ContactForm } from "../contact-form";

async function EditContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const [{ data: contact }, { data: companies }, salesPeople] = await Promise.all([
    supabase
      .from("contacts")
      .select("id, first_name, last_name, job_title, email, phone, company_id, source_id, notes, owner_id, team_id, owner:profiles!contacts_owner_id_fkey(full_name, email)")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
    getSalesPeople(supabase, user),
  ]);
  if (!contact) notFound();
  const sources = await getOptions(supabase, "lead_source", contact.source_id);
  const owner = contact.owner as unknown as { full_name: string | null; email: string } | null;
  if (!canEdit(user, contact)) redirect(`/contacts/view?id=${id}`);
  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${personName(contact)}`} back={{ href: `/contacts/view?id=${id}`, label: personName(contact) }} />
      <ContactForm
        contact={contact}
        companies={companies ?? []}
        sources={sources}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={owner?.full_name ?? owner?.email ?? ""}
        cancelHref={`/contacts/view?id=${id}`}
      />
    </div>
  );
}

export default clientPage(EditContactPage, "Edit contact");
