import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { UUID, canEdit } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { CustomerForm } from "../../customer-form";

export const metadata = { title: "Edit customer · Pipeline CRM" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const [{ data: customer }, { data: companies }] = await Promise.all([
    supabase.from("contacts").select("id, first_name, last_name, job_title, email, phone, company_id, notes, owner_id, team_id").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000),
  ]);
  if (!customer) notFound();
  if (!canEdit(user, customer)) redirect(`/customers/${id}`);
  return (
    <div className="space-y-6">
      <PageHeader title={`Edit ${personName(customer)}`} back={{ href: `/customers/${id}`, label: personName(customer) }} />
      <CustomerForm customer={customer} companies={companies ?? []} cancelHref={`/customers/${id}`} />
    </div>
  );
}
