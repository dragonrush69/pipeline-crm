"use client";

import { clientPage, redirect } from "@/lib/runtime";
import { PageHeader } from "@/components/page";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { canChooseSalesContact, getOptions, getSalesPeople } from "@/lib/data";
import { CompanyForm } from "../company-form";

async function NewCompanyPage() {
  const user = (await getCurrentUser())!;
  if (user.role === "viewer") redirect("/companies");
  const supabase = await createClient();
  const [sizes, salesPeople] = await Promise.all([getOptions(supabase, "company_size"), getSalesPeople(supabase, user)]);
  return (
    <div className="space-y-6">
      <PageHeader title="New company" back={{ href: "/companies", label: "Companies" }} />
      <CompanyForm
        sizes={sizes}
        salesPeople={salesPeople}
        chooseSalesContact={canChooseSalesContact(user)}
        currentSalesContact={user.fullName ?? user.email}
        cancelHref="/companies"
      />
    </div>
  );
}

export default clientPage(NewCompanyPage, "New company");
