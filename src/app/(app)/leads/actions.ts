import { action, redirect, revalidatePath } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/client";
import { fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { leadSchema, similarCompanies, statusChangeSchema } from "@/lib/domain/leads";
import { UUID, findDuplicates } from "@/lib/data";
import type { FormState } from "../companies/actions";

const FIELDS = ["firstName", "lastName", "jobTitle", "email", "phone", "companyId", "newCompanyName", "sourceId", "ownerId", "notes"] as const;

/** F-010 / F-013: add a lead (a Prospect contact at New, D-024), optionally creating its company. */
async function _saveLead(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, FIELDS);
  const parsed = leadSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const l = parsed.data;
  const supabase = await createClient();

  if (formData.get("confirmDuplicate") !== "yes") {
    const duplicates = await findDuplicates(supabase, l.email);
    if (duplicates.length) return { duplicates, values };
  }

  let companyId = l.companyId ?? null;
  if (l.newCompanyName) {
    if (formData.get("createCompanyAnyway") !== "yes") {
      const { data: existing } = await supabase.from("companies").select("id, name").is("deleted_at", null).limit(2000);
      const similar = similarCompanies(l.newCompanyName, existing ?? []);
      if (similar.length) {
        return {
          values,
          errors: {
            newCompanyName: `We already have ${similar.map((s) => `"${s.name}"`).join(", ")}. Pick it from the Company list, or tick "Create a new company anyway".`,
          },
          message: "This company may already exist.",
        };
      }
    }
    const { data: company, error } = await supabase
      .from("companies")
      .insert({ name: l.newCompanyName, ...(l.ownerId ? { owner_id: l.ownerId } : {}) })
      .select("id")
      .single();
    if (error) return { message: friendlyError(error.message, error.code), values };
    companyId = company.id;
  }

  const { data: lead, error } = await supabase
    .from("contacts")
    .insert({
      first_name: l.firstName,
      last_name: l.lastName ?? "",
      job_title: l.jobTitle ?? null,
      email: l.email ?? null,
      phone: l.phone ?? null,
      company_id: companyId,
      source_id: l.sourceId ?? null,
      notes: l.notes ?? null,
      lead_status: "new",
      ...(l.ownerId ? { owner_id: l.ownerId } : {}),
    })
    .select("id")
    .single();
  if (error) {
    // Don't leave behind a company made just for this lead.
    if (l.newCompanyName && companyId) await supabase.rpc("soft_delete_record", { p_table: "companies", p_id: companyId });
    return { message: friendlyError(error.message, error.code), values };
  }

  revalidatePath("/leads");
  revalidatePath("/contacts");
  redirect(`/contacts/view?id=${lead.id}&ok=lead&next=lead#next-step`);
}

/** F-011: move a lead to another status. Unqualified needs a reason. */
async function _setLeadStatus(formData: FormData) {
  const id = String(formData.get("id"));
  if (!UUID.test(id)) redirect("/leads");
  const back = `/contacts/view?id=${id}`;
  const parsed = statusChangeSchema.safeParse(formValues(formData, ["status", "reasonId", "notes"]));
  if (!parsed.success) redirect(`${back}?error=${encodeURIComponent(parsed.error.issues[0].message)}#lead-status`);
  const s = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("contacts")
    .update({
      lead_status: s.status,
      unqualified_reason_id: s.status === "unqualified" ? s.reasonId : null,
      unqualified_notes: s.status === "unqualified" ? (s.notes ?? null) : null,
    })
    .eq("id", id)
    .select("id")
    .single();
  if (error) redirect(`${back}?error=${encodeURIComponent(friendlyError(error.message, error.code))}#lead-status`);
  revalidatePath("/leads");
  redirect(`${back}?ok=status#lead-status`);
}

// Browser versions of the save functions (D-029).
export const saveLead = action(_saveLead);
export const setLeadStatus = action(_setLeadStatus);
