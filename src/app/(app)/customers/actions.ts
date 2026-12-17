"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { customerSchema, fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import type { FormState } from "../companies/actions";

/** F-021 / F-023: create or edit a customer, optionally linked to a company. */
export async function saveCustomer(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["id", "firstName", "lastName", "jobTitle", "email", "phone", "companyId", "notes"]);
  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };

  const c = parsed.data;
  const row = {
    first_name: c.firstName,
    last_name: c.lastName ?? "",
    job_title: c.jobTitle ?? null,
    email: c.email ?? null,
    phone: c.phone ?? null,
    company_id: c.companyId ?? null,
    notes: c.notes ?? null,
  };
  const supabase = await createClient();
  const result = c.id
    ? await supabase.from("contacts").update(row).eq("id", c.id).select("id").single()
    : await supabase.from("contacts").insert(row).select("id").single();
  if (result.error) return { message: friendlyError(result.error.message, result.error.code) };

  revalidatePath("/customers");
  if (c.companyId) revalidatePath(`/companies/${c.companyId}`);
  // Added from a company page: go back there.
  if (!c.id && c.companyId && formData.get("returnToCompany") === "yes") redirect(`/companies/${c.companyId}?ok=linked#customers`);
  redirect(`/customers/${result.data.id}?ok=${c.id ? "saved" : "created"}`);
}
