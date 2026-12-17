import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { UUID } from "@/lib/data";
import { CustomerForm } from "../customer-form";

export const metadata = { title: "New customer · Pipeline CRM" };

export default async function NewCustomerPage({ searchParams }: { searchParams: Promise<{ company?: string }> }) {
  const user = (await getCurrentUser())!;
  if (user.role === "viewer") redirect("/customers");
  const { company } = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id, name").is("deleted_at", null).order("name").limit(1000);
  const fromCompany = company && UUID.test(company) ? (companies ?? []).find((c) => c.id === company) : undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title="New customer"
        subtitle={fromCompany ? `for ${fromCompany.name}` : undefined}
        back={fromCompany ? { href: `/companies/${fromCompany.id}#customers`, label: fromCompany.name } : { href: "/customers", label: "Customers" }}
      />
      <CustomerForm
        customer={{ company_id: fromCompany?.id }}
        companies={companies ?? []}
        returnToCompany={!!fromCompany}
        cancelHref={fromCompany ? `/companies/${fromCompany.id}#customers` : "/customers"}
      />
    </div>
  );
}
