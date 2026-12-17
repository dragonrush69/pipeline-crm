import { action, redirect, revalidatePath } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/client";
import { UUID } from "@/lib/data";
import { fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { CONFIDENCE, dealSchema, openDealSchema, stageMoveSchema } from "@/lib/domain/pipeline";
import type { FormState } from "../companies/actions";

function refresh(dealId?: string) {
  revalidatePath("/deals");
  if (dealId) revalidatePath(`/deals/view?id=${dealId}`);
  revalidatePath("/leads");
  revalidatePath("/contacts");
  revalidatePath("/companies");
  revalidatePath("/");
}

/** F-031 / F-037: create or edit a deal. */
async function _saveDeal(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["id", "name", "value", "companyId", "contactId", "expectedClose", "confidence", "ownerId", "notes"]);
  const id = UUID.test(values.id ?? "") ? values.id : undefined;
  const parsed = dealSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const d = parsed.data;
  if (!d.companyId && !d.contactId) return { errors: { companyId: "Pick a company" }, message: "Please fix the highlighted fields.", values };

  const row = {
    name: d.name,
    value: d.value,
    company_id: d.companyId ?? null,
    contact_id: d.contactId ?? null,
    expected_close_date: d.expectedClose ?? null,
    close_confidence: d.confidence,
    notes: d.notes ?? null,
    ...(d.ownerId ? { owner_id: d.ownerId } : {}),
  };
  const supabase = await createClient();
  let dealId = id;
  if (id) {
    const { error } = await supabase.from("deals").update(row).eq("id", id).select("id").single();
    if (error) return { message: friendlyError(error.message, error.code), values };
  } else {
    const { data: first } = await supabase.from("pipeline_stages").select("id").eq("kind", "open").order("position").limit(1).single();
    const { data, error } = await supabase.from("deals").insert({ ...row, stage_id: first?.id }).select("id").single();
    if (error) return { message: friendlyError(error.message, error.code), values };
    dealId = data.id;
  }
  refresh(dealId);
  redirect(id ? `/deals/view?id=${dealId}&ok=saved` : `/deals/view?id=${dealId}&ok=created&next=deal#next-step`);
}

/** F-012: open a deal from a qualified lead. */
async function _openDealFromLead(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["leadId", "name", "value", "companyId", "expectedClose", "ownerId"]);
  if (!UUID.test(values.leadId ?? "")) return { message: "Something went wrong. Please reload the page.", values };
  const parsed = openDealSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_deal", {
    p_contact: values.leadId,
    p_name: d.name,
    p_value: d.value,
    p_company: d.companyId ?? null,
    p_close: d.expectedClose ?? null,
    p_owner: d.ownerId ?? null,
  });
  if (error) {
    const message = friendlyError(error.message, error.code);
    return message === "Pick a company for this deal." ? { errors: { companyId: message }, message: "Please fix the highlighted fields.", values } : { message, values };
  }
  refresh(data as string);
  revalidatePath(`/contacts/view?id=${values.leadId}`);
  redirect(`/deals/view?id=${data}&ok=opened&next=deal#next-step`);
}

export type MoveResult = { ok: true; message: string } | { ok: false; message: string };

/** F-032 / F-033 / F-036: move a deal to another stage (used by the board). */
async function _moveDeal(input: { dealId: string; stageId: string; lossReasonId?: string; lostNotes?: string }): Promise<MoveResult> {
  if (!UUID.test(input.dealId) || !UUID.test(input.stageId)) return { ok: false, message: "Something went wrong. Please reload the page." };
  const supabase = await createClient();
  const [{ data: stage }, { data: deal }] = await Promise.all([
    supabase.from("pipeline_stages").select("id, name, kind").eq("id", input.stageId).single(),
    supabase.from("deals").select("id, stage_id, company:companies!deals_company_id_fkey(name)").eq("id", input.dealId).single(),
  ]);
  if (!stage || !deal) return { ok: false, message: "That deal is no longer available." };
  if (deal.stage_id === stage.id) return { ok: true, message: "" };
  const parsed = stageMoveSchema.safeParse({ stageId: stage.id, kind: stage.kind, lossReasonId: input.lossReasonId, lostNotes: input.lostNotes });
  if (!parsed.success) return { ok: false, message: "Pick why the deal was lost." };

  // F-035: steps left unticked in the stage it's leaving.
  const [{ data: steps }, { data: ticked }] = await Promise.all([
    supabase.from("sales_steps").select("id, label, position").eq("stage_id", deal.stage_id).eq("is_active", true).order("position"),
    supabase.from("deal_steps").select("step_id").eq("deal_id", deal.id),
  ]);
  const done = new Set((ticked ?? []).map((t) => t.step_id));
  const left = (steps ?? []).filter((s) => !done.has(s.id)).map((s) => s.label);

  const { error } = await supabase
    .from("deals")
    .update({
      stage_id: stage.id,
      ...(stage.kind === "lost" ? { loss_reason_id: parsed.data.lossReasonId, lost_reason: parsed.data.lostNotes ?? null } : {}),
    })
    .eq("id", deal.id)
    .select("id")
    .single();
  if (error) return { ok: false, message: friendlyError(error.message, error.code) };
  refresh(deal.id);

  const company = (deal.company as unknown as { name: string } | null)?.name;
  if (stage.kind === "won") return { ok: true, message: `Won! ${company ? `${company} and its contacts are` : "The contact is"} now a Customer.` };
  if (stage.kind === "lost") return { ok: true, message: "Marked as lost." };
  return { ok: true, message: `Moved to ${stage.name}.${left.length ? ` Not ticked: ${left.join(", ")}.` : ""}` };
}

/** The same move from a form on the deal page. */
async function _moveDealForm(formData: FormData) {
  const dealId = String(formData.get("dealId"));
  const result = await moveDeal({
    dealId,
    stageId: String(formData.get("stageId")),
    lossReasonId: String(formData.get("lossReasonId") ?? "") || undefined,
    lostNotes: String(formData.get("lostNotes") ?? "") || undefined,
  });
  if (!UUID.test(dealId)) redirect("/deals");
  const msg = encodeURIComponent(result.message);
  redirect(result.ok ? `/deals/view?id=${dealId}&moved=${msg}` : `/deals/view?id=${dealId}&error=${msg}#stage`);
}

/** F-037: update the expected close date and how sure we are of it. */
async function _updateForecast(formData: FormData) {
  const dealId = String(formData.get("dealId"));
  if (!UUID.test(dealId)) redirect("/deals");
  const date = String(formData.get("expectedClose") ?? "");
  const confidence = String(formData.get("confidence") ?? "");
  if ((date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) || !(CONFIDENCE as readonly string[]).includes(confidence)) {
    redirect(`/deals/view?id=${dealId}&error=${encodeURIComponent("Enter a date and pick a confidence level.")}#forecast`);
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("deals")
    .update({ expected_close_date: date || null, close_confidence: confidence })
    .eq("id", dealId)
    .select("id")
    .single();
  if (error) redirect(`/deals/view?id=${dealId}&error=${encodeURIComponent(friendlyError(error.message, error.code))}#forecast`);
  refresh(dealId);
  redirect(`/deals/view?id=${dealId}&ok=forecast#forecast`);
}

/** F-035: tick or untick a sales step. */
async function _toggleStep(formData: FormData) {
  const dealId = String(formData.get("dealId"));
  const stepId = String(formData.get("stepId"));
  if (!UUID.test(dealId) || !UUID.test(stepId)) redirect("/deals");
  const supabase = await createClient();
  const { error } =
    formData.get("done") === "1"
      ? await supabase.from("deal_steps").insert({ deal_id: dealId, step_id: stepId }).select("id").single()
      : await supabase.from("deal_steps").delete().eq("deal_id", dealId).eq("step_id", stepId).select("id").single();
  if (error) redirect(`/deals/view?id=${dealId}&error=${encodeURIComponent(friendlyError(error.message, error.code))}#steps`);
  refresh(dealId);
  revalidatePath("/tasks");
  redirect(`/deals/view?id=${dealId}&ok=${formData.get("done") === "1" ? "ticked" : "unticked"}#steps`);
}

// Browser versions of the save functions (D-029).
export const saveDeal = action(_saveDeal);
export const openDealFromLead = action(_openDealFromLead);
export const moveDeal = action(_moveDeal);
export const moveDealForm = action(_moveDealForm);
export const updateForecast = action(_updateForecast);
export const toggleStep = action(_toggleStep);
