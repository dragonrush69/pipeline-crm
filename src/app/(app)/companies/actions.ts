import { action, redirect, revalidatePath, withParams } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/client";
import { companySchema, fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { UUID, type Duplicate } from "@/lib/data";

export interface FormState {
  errors?: Record<string, string>;
  message?: string;
  /** What was typed, so the form keeps it after an error. */
  values?: Record<string, string>;
  /** F-013. */
  duplicates?: Duplicate[];
}

/** F-020 / F-025: create or edit a company. */
async function _saveCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["id", "name", "website", "industry", "sizeId", "address", "notes", "ownerId"]);
  const parsed = companySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };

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
  if (result.error) return { message: friendlyError(result.error.message, result.error.code), values };

  revalidatePath("/companies");
  redirect(`/companies/view?id=${result.data.id}&ok=${c.id ? "saved" : "created"}`);
}

function toCompany(companyId: string, params: Record<string, string> = {}): never {
  revalidatePath(`/companies/view?id=${companyId}`);
  revalidatePath("/companies");
  revalidatePath("/contacts");
  const qs = new URLSearchParams(params).toString();
  redirect(`/companies/view?id=${companyId}${qs ? `&${qs}` : ""}#contacts`);
}

/** F-023: link a contact. Moving them from another company needs confirming first. */
async function _linkContact(formData: FormData) {
  const companyId = String(formData.get("companyId"));
  const contactId = String(formData.get("contactId") ?? "");
  if (!UUID.test(companyId)) redirect("/companies");
  if (!UUID.test(contactId)) toCompany(companyId, { error: "Pick a contact to link." });

  const supabase = await createClient();
  const { data: contact } = await supabase.from("contacts").select("company_id").eq("id", contactId).maybeSingle();
  if (!contact) toCompany(companyId, { error: "That contact couldn't be found." });
  if (contact.company_id && contact.company_id !== companyId && formData.get("confirm") !== "yes") {
    toCompany(companyId, { move: contactId });
  }
  const { error } = await supabase.from("contacts").update({ company_id: companyId }).eq("id", contactId);
  if (error) toCompany(companyId, { error: friendlyError(error.message, error.code) });
  toCompany(companyId, { ok: "linked" });
}

/** F-023: unlink a contact; the contact record is kept. Clearing the primary is handled by the database (F-024). */
async function _unlinkContact(formData: FormData) {
  const companyId = String(formData.get("companyId"));
  const contactId = String(formData.get("contactId"));
  const supabase = await createClient();
  const { error } = await supabase.from("contacts").update({ company_id: null }).eq("id", contactId).eq("company_id", companyId);
  if (error) toCompany(companyId, { error: friendlyError(error.message, error.code) });
  const returnTo = String(formData.get("returnTo") ?? "");
  if (returnTo.startsWith("/contacts/view?id=")) {
    revalidatePath(returnTo);
    redirect(withParams(returnTo, "ok=unlinked"));
  }
  toCompany(companyId, { ok: "unlinked" });
}

/** F-024: choose (or clear) the primary contact. */
async function _setPrimaryContact(formData: FormData) {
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

// Browser versions of the save functions (D-029).
export const saveCompany = action(_saveCompany);
export const linkContact = action(_linkContact);
export const unlinkContact = action(_unlinkContact);
export const setPrimaryContact = action(_setPrimaryContact);
