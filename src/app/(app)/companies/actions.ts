"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { companySchema, fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { UUID } from "@/lib/data";

export interface FormState {
  errors?: Record<string, string>;
  message?: string;
}

/** F-020 / F-025: create or edit a company. */
export async function saveCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["id", "name", "website", "industry", "sizeId", "address", "notes", "ownerId"]);
  const parsed = companySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };

  const c = parsed.data;
  const row = {
    name: c.name,
    website: c.website ?? null,
    industry: c.industry ?? null,
    size_id: c.sizeId ?? null,
    address: c.address ?? null,
    notes: c.notes ?? null,
    ...(c.ownerId ? { owner_id: c.ownerId } : {}),
  };
  const supabase = await createClient();
  const result = c.id
    ? await supabase.from("companies").update(row).eq("id", c.id).select("id").single()
    : await supabase.from("companies").insert(row).select("id").single();
  if (result.error) return { message: friendlyError(result.error.message, result.error.code) };

  revalidatePath("/companies");
  redirect(`/companies/${result.data.id}?ok=${c.id ? "saved" : "created"}`);
}

function toCompany(companyId: string, params: Record<string, string> = {}): never {
  revalidatePath(`/companies/${companyId}`);
  revalidatePath("/companies");
  revalidatePath("/customers");
  const qs = new URLSearchParams(params).toString();
  redirect(`/companies/${companyId}${qs ? `?${qs}` : ""}#customers`);
}

/** F-023: link a customer. Moving them from another company needs confirming first. */
export async function linkCustomer(formData: FormData) {
  const companyId = String(formData.get("companyId"));
  const contactId = String(formData.get("contactId") ?? "");
  if (!UUID.test(companyId)) redirect("/companies");
  if (!UUID.test(contactId)) toCompany(companyId, { error: "Pick a customer to link." });

  const supabase = await createClient();
  const { data: contact } = await supabase.from("contacts").select("company_id").eq("id", contactId).maybeSingle();
  if (!contact) toCompany(companyId, { error: "That customer couldn't be found." });
  if (contact.company_id && contact.company_id !== companyId && formData.get("confirm") !== "yes") {
    toCompany(companyId, { move: contactId });
  }
  const { error } = await supabase.from("contacts").update({ company_id: companyId }).eq("id", contactId);
  if (error) toCompany(companyId, { error: friendlyError(error.message, error.code) });
  toCompany(companyId, { ok: "linked" });
}

/** F-023: unlink a customer; the customer record is kept. Clearing the primary is handled by the database (F-024). */
export async function unlinkCustomer(formData: FormData) {
  const companyId = String(formData.get("companyId"));
  const contactId = String(formData.get("contactId"));
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update({ company_id: null }).eq("id", contactId).eq("company_id", companyId);
  if (error) toCompany(companyId, { error: friendlyError(error.message, error.code) });
  const returnTo = String(formData.get("returnTo") ?? "");
  if (returnTo.startsWith("/customers/")) {
    revalidatePath(returnTo);
    redirect(`${returnTo}?ok=unlinked`);
  }
  toCompany(companyId, { ok: "unlinked" });
}

/** F-024: choose (or clear) the primary customer. */
export async function setPrimaryCustomer(formData: FormData) {
  const companyId = String(formData.get("companyId"));
  const contactId = String(formData.get("contactId") ?? "");
  const supabase = await createClient();
  const { error } = await supabase
    .from("companies")
    .update({ primary_contact_id: UUID.test(contactId) ? contactId : null })
    .eq("id", companyId);
  if (error) toCompany(companyId, { error: friendlyError(error.message, error.code) });
  toCompany(companyId, { ok: UUID.test(contactId) ? "primary" : "primary-cleared" });
}
