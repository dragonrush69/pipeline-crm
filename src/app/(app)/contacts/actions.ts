import { action, redirect, revalidatePath } from "@/lib/runtime";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { contactSchema, fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { UUID, findDuplicates } from "@/lib/data";
import type { FormState } from "../companies/actions";

/** F-021 / F-023 / F-013: create or edit a contact, optionally linked to a company. */
async function _saveContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["id", "firstName", "lastName", "jobTitle", "email", "phone", "companyId", "sourceId", "ownerId", "notes"]);
  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };

  const c = parsed.data;
  const supabase = await createClient();

  if (formData.get("confirmDuplicate") !== "yes") {
    const duplicates = await findDuplicates(supabase, c.email, c.id);
    if (duplicates.length) return { duplicates, values };
  }

  const row = {
    first_name: c.firstName,
    last_name: c.lastName ?? "",
    job_title: c.jobTitle ?? null,
    email: c.email ?? null,
    phone: c.phone ?? null,
    company_id: c.companyId ?? null,
    source_id: c.sourceId ?? null,
    notes: c.notes ?? null,
    ...(c.ownerId ? { owner_id: c.ownerId } : {}),
  };
  const result = c.id
    ? await supabase.from("contacts").update(row).eq("id", c.id).select("id").single()
    : await supabase.from("contacts").insert(row).select("id").single();
  if (result.error) return { message: friendlyError(result.error.message, result.error.code), values };

  revalidatePath("/contacts");
  if (c.companyId) revalidatePath(`/companies/view?id=${c.companyId}`);
  // Added from a company page: go back there.
  if (!c.id && c.companyId && formData.get("returnToCompany") === "yes") redirect(`/companies/view?id=${c.companyId}&ok=linked#contacts`);
  redirect(`/contacts/view?id=${result.data.id}&ok=${c.id ? "saved" : "created"}`);
}

/**
 * F-015: admins correct Prospect / Customer by hand. The database refuses anyone else.
 * A contact who becomes a customer leaves the leads list.
 */
async function _setPartyType(formData: FormData) {
  const user = await getCurrentUser();
  const table = formData.get("table") === "companies" ? "companies" : "contacts";
  const id = String(formData.get("id"));
  const type = formData.get("type") === "customer" ? "customer" : "prospect";
  if (!UUID.test(id)) redirect("/");
  const back = `/${table}/view?id=${id}`;
  if (user?.role !== "admin") redirect(`${back}?error=${encodeURIComponent("Only admins can change Prospect or Customer.")}`);

  const supabase = await createClient();
  const change = table === "contacts" && type === "customer" ? { type, lead_status: null } : { type };
  const { error } = await supabase.from(table).update(change).eq("id", id);
  if (error) redirect(`${back}?error=${encodeURIComponent(friendlyError(error.message, error.code))}`);
  revalidatePath(`/${table}`);
  revalidatePath("/leads");
  redirect(`${back}?ok=type`);
}

// Browser versions of the save functions (D-029).
export const saveContact = action(_saveContact);
export const setPartyType = action(_setPartyType);
