import { action, redirect, revalidatePath } from "@/lib/runtime";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { friendlyError, optionLabelSchema, salesPersonSchema, formValues, fieldErrors } from "@/lib/domain/records";

// F-070 / F-071. The database only lets admins make these changes; this check just gives a clear answer.
async function adminClient() {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  return createClient();
}

function back(params: Record<string, string>, anchor: string): never {
  revalidatePath("/options");
  redirect(`/options?${new URLSearchParams({ section: anchor, ...params })}`); // back to the section it came from
}

async function _addOption(formData: FormData) {
  const supabase = await adminClient();
  const list = String(formData.get("list"));
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, list);
  const { data: last } = await supabase.from("option_values").select("position").eq("list_key", list).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("option_values").insert({ list_key: list, label: parsed.data, position: (last?.position ?? 0) + 1 });
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already on the list.` : friendlyError(error.message, error.code) }, list);
  back({ ok: `Added "${parsed.data}".` }, list);
}

async function _renameOption(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const list = String(formData.get("list"));
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, list);
  const { error } = await supabase.from("option_values").update({ label: parsed.data }).eq("id", id);
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already on the list.` : friendlyError(error.message, error.code) }, list);
  back({ ok: `Renamed to "${parsed.data}".` }, list);
}

async function _moveOption(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const list = String(formData.get("list"));
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const { data: options } = await supabase.from("option_values").select("id, position").eq("list_key", list).order("position");
  const rows = options ?? [];
  const i = rows.findIndex((o) => o.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= rows.length) back({}, list);
  // Renumber the whole list so positions stay tidy, swapping the two neighbours.
  const order = rows.map((r) => r.id);
  [order[i], order[j]] = [order[j], order[i]];
  for (const [n, optionId] of order.entries()) {
    const { error } = await supabase.from("option_values").update({ position: n + 1 }).eq("id", optionId);
    if (error) back({ error: friendlyError(error.message, error.code) }, list);
  }
  back({}, list);
}

async function _setOptionActive(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const list = String(formData.get("list"));
  const active = formData.get("active") === "true";
  const { data, error } = await supabase.from("option_values").update({ is_active: active }).eq("id", id).select("label").single();
  if (error) back({ error: friendlyError(error.message, error.code) }, list);
  back({ ok: active ? `"${data.label}" is available again.` : `"${data.label}" is retired. Records that already use it keep it.` }, list);
}

async function _inviteSalesPerson(formData: FormData) {
  const supabase = await adminClient();
  const values = formValues(formData, ["fullName", "email", "role", "teamId"]);
  const parsed = salesPersonSchema.safeParse(values);
  if (!parsed.success) {
    const errs = fieldErrors(parsed.error);
    back({ error: Object.values(errs)[0] }, "sales-people");
  }
  const { fullName, email, role, teamId } = parsed.data;
  const { data: existing } = await supabase.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing) back({ error: `${email} already has an account.` }, "sales-people");
  const { error } = await supabase.from("invitations").insert({ full_name: fullName, email, role, team_id: teamId ?? null });
  if (error) back({ error: error.code === "23505" ? `${email} has already been invited.` : friendlyError(error.message, error.code) }, "sales-people");
  back({ ok: `${fullName} is invited. They can sign in with Google using ${email}.` }, "sales-people");
}

async function _cancelInvitation(formData: FormData) {
  const supabase = await adminClient();
  const { error } = await supabase.from("invitations").delete().eq("id", String(formData.get("id"))).is("accepted_at", null);
  if (error) back({ error: friendlyError(error.message, error.code) }, "sales-people");
  back({ ok: "Invitation cancelled." }, "sales-people");
}

async function _setUserActive(formData: FormData) {
  const supabase = await adminClient();
  const active = formData.get("active") === "true";
  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", String(formData.get("id")))
    .select("full_name, email")
    .single();
  if (error) back({ error: friendlyError(error.message, error.code) }, "sales-people");
  const who = data.full_name ?? data.email;
  back({ ok: active ? `${who} can sign in again.` : `${who} is deactivated and can no longer sign in.` }, "sales-people");
}

/** F-075: how many days before a lead is Going cold. */
async function _setGoingColdDays(formData: FormData) {
  const supabase = await adminClient();
  const days = Number(formData.get("days"));
  if (!Number.isInteger(days) || days < 1 || days > 90) back({ error: "Enter a whole number of days from 1 to 90." }, "going-cold");
  const { error } = await supabase.from("app_settings").update({ value: days }).eq("key", "going_cold_days").select("key").single();
  if (error) back({ error: friendlyError(error.message, error.code) }, "going-cold");
  revalidatePath("/leads");
  revalidatePath("/");
  back({ ok: `Leads now go cold after ${days} ${days === 1 ? "day" : "days"}.` }, "going-cold");
}

// F-074: sales steps (stage checklists).
const STEP_ANCHOR = "sales-steps";

async function _addStep(formData: FormData) {
  const supabase = await adminClient();
  const stageId = String(formData.get("stageId"));
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, STEP_ANCHOR);
  const { data: last } = await supabase.from("sales_steps").select("position").eq("stage_id", stageId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("sales_steps").insert({ stage_id: stageId, label: parsed.data, position: (last?.position ?? 0) + 1 });
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already a step in that stage.` : friendlyError(error.message, error.code) }, STEP_ANCHOR);
  back({ ok: `Added "${parsed.data}".` }, STEP_ANCHOR);
}

async function _renameStep(formData: FormData) {
  const supabase = await adminClient();
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, STEP_ANCHOR);
  const { error } = await supabase.from("sales_steps").update({ label: parsed.data }).eq("id", String(formData.get("id")));
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already a step in that stage.` : friendlyError(error.message, error.code) }, STEP_ANCHOR);
  back({ ok: `Renamed to "${parsed.data}". Deals that already ticked it keep the old name.` }, STEP_ANCHOR);
}

async function _moveStep(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const { data: step } = await supabase.from("sales_steps").select("stage_id").eq("id", id).single();
  const { data: steps } = await supabase.from("sales_steps").select("id").eq("stage_id", step?.stage_id ?? "").order("position").order("label");
  const order = (steps ?? []).map((s) => s.id);
  const i = order.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= order.length) back({}, STEP_ANCHOR);
  [order[i], order[j]] = [order[j], order[i]];
  for (const [n, stepId] of order.entries()) {
    const { error } = await supabase.from("sales_steps").update({ position: n + 1 }).eq("id", stepId);
    if (error) back({ error: friendlyError(error.message, error.code) }, STEP_ANCHOR);
  }
  back({}, STEP_ANCHOR);
}

async function _setStepActive(formData: FormData) {
  const supabase = await adminClient();
  const active = formData.get("active") === "true";
  const { data, error } = await supabase.from("sales_steps").update({ is_active: active }).eq("id", String(formData.get("id"))).select("label").single();
  if (error) back({ error: friendlyError(error.message, error.code) }, STEP_ANCHOR);
  back({ ok: active ? `"${data.label}" is back on the checklist.` : `"${data.label}" is retired. Deals that already ticked it keep it.` }, STEP_ANCHOR);
}

// Browser versions of the save functions (D-029).
export const addOption = action(_addOption);
export const renameOption = action(_renameOption);
export const moveOption = action(_moveOption);
export const setOptionActive = action(_setOptionActive);
export const inviteSalesPerson = action(_inviteSalesPerson);
export const cancelInvitation = action(_cancelInvitation);
export const setUserActive = action(_setUserActive);
export const setGoingColdDays = action(_setGoingColdDays);
export const addStep = action(_addStep);
export const renameStep = action(_renameStep);
export const moveStep = action(_moveStep);
export const setStepActive = action(_setStepActive);
