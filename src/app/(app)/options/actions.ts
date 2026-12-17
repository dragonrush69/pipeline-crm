"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { friendlyError, optionLabelSchema, salesPersonSchema, formValues, fieldErrors } from "@/lib/domain/records";

// F-070 / F-071. The database only lets admins make these changes; this check just gives a clear answer.
async function adminClient() {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  return createClient();
}

function back(params: Record<string, string>, anchor: string): never {
  revalidatePath("/options");
  redirect(`/options?${new URLSearchParams(params)}#${anchor}`);
}

export async function addOption(formData: FormData) {
  const supabase = await adminClient();
  const list = String(formData.get("list"));
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, list);
  const { data: last } = await supabase.from("option_values").select("position").eq("list_key", list).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("option_values").insert({ list_key: list, label: parsed.data, position: (last?.position ?? 0) + 1 });
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already on the list.` : friendlyError(error.message, error.code) }, list);
  back({ ok: `Added "${parsed.data}".` }, list);
}

export async function renameOption(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const list = String(formData.get("list"));
  const parsed = optionLabelSchema.safeParse(formData.get("label"));
  if (!parsed.success) back({ error: parsed.error.issues[0].message }, list);
  const { error } = await supabase.from("option_values").update({ label: parsed.data }).eq("id", id);
  if (error) back({ error: error.code === "23505" ? `"${parsed.data}" is already on the list.` : friendlyError(error.message, error.code) }, list);
  back({ ok: `Renamed to "${parsed.data}".` }, list);
}

export async function moveOption(formData: FormData) {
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

export async function setOptionActive(formData: FormData) {
  const supabase = await adminClient();
  const id = String(formData.get("id"));
  const list = String(formData.get("list"));
  const active = formData.get("active") === "true";
  const { data, error } = await supabase.from("option_values").update({ is_active: active }).eq("id", id).select("label").single();
  if (error) back({ error: friendlyError(error.message, error.code) }, list);
  back({ ok: active ? `"${data.label}" is available again.` : `"${data.label}" is retired. Records that already use it keep it.` }, list);
}

export async function inviteSalesPerson(formData: FormData) {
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

export async function cancelInvitation(formData: FormData) {
  const supabase = await adminClient();
  const { error } = await supabase.from("invitations").delete().eq("id", String(formData.get("id"))).is("accepted_at", null);
  if (error) back({ error: friendlyError(error.message, error.code) }, "sales-people");
  back({ ok: "Invitation cancelled." }, "sales-people");
}

export async function setUserActive(formData: FormData) {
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
export async function setGoingColdDays(formData: FormData) {
  const supabase = await adminClient();
  const days = Number(formData.get("days"));
  if (!Number.isInteger(days) || days < 1 || days > 90) back({ error: "Enter a whole number of days from 1 to 90." }, "going-cold");
  const { error } = await supabase.from("app_settings").update({ value: days }).eq("key", "going_cold_days").select("key").single();
  if (error) back({ error: friendlyError(error.message, error.code) }, "going-cold");
  revalidatePath("/leads");
  revalidatePath("/");
  back({ ok: `Leads now go cold after ${days} ${days === 1 ? "day" : "days"}.` }, "going-cold");
}
