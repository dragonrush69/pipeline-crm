"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTimeZone } from "@/lib/time-zone";
import { UUID } from "@/lib/data";
import { fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { activitySchema, dueLocal, safeReturnTo, taskSchema } from "@/lib/domain/activities";
import { zonedToUtc } from "@/lib/domain/time";
import type { FormState } from "../companies/actions";

/** The record a form is about: a contact or a company (leads are contacts, D-024). */
function about(formData: FormData) {
  const contactId = String(formData.get("contactId") ?? "");
  const companyId = String(formData.get("companyId") ?? "");
  return {
    contact_id: UUID.test(contactId) ? contactId : null,
    company_id: UUID.test(companyId) ? companyId : null,
  };
}

function refresh(returnTo: string) {
  revalidatePath(returnTo);
  revalidatePath("/leads");
  revalidatePath("/tasks");
  revalidatePath("/activities");
  revalidatePath("/");
}

/** F-040: log a call, email, meeting or note, then offer the next step (F-043). */
export async function logActivity(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["type", "subject", "details", "outcome", "occurredAt", "duration"]);
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? ""));
  const target = about(formData);
  if (!returnTo || (!target.contact_id && !target.company_id)) return { message: "Something went wrong. Please reload the page.", values };

  const parsed = activitySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const a = parsed.data;
  const tz = await getTimeZone();

  const supabase = await createClient();
  const { error } = await supabase.from("activities").insert({
    type: a.type,
    subject: a.subject,
    details: a.details ?? null,
    outcome: a.outcome ?? null,
    occurred_at: zonedToUtc(a.occurredAt, tz).toISOString(),
    duration_minutes: a.duration ?? null,
    ...target,
  });
  if (error) return { message: friendlyError(error.message, error.code), values };
  refresh(returnTo);
  redirect(`${returnTo}?ok=logged&next=${a.type}#next-step`);
}

/** F-050 / F-043: add a task (or the next step) to a record or to My tasks. */
export async function addTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["title", "dueDate", "dueTime", "priority", "assigneeId"]);
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? ""));
  if (!returnTo) return { message: "Something went wrong. Please reload the page.", values };
  const parsed = taskSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const t = parsed.data;
  const local = dueLocal(t);
  const tz = await getTimeZone();

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    title: t.title,
    due_at: local ? zonedToUtc(local, tz).toISOString() : null,
    priority: t.priority,
    ...about(formData),
    ...(t.assigneeId ? { owner_id: t.assigneeId } : {}),
  });
  if (error) return { message: friendlyError(error.message, error.code), values };
  refresh(returnTo);
  redirect(`${returnTo}?ok=task#tasks`);
}

/** F-050: tick a task off, or reopen it. */
export async function setTaskStatus(formData: FormData) {
  const id = String(formData.get("id"));
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? "")) ?? "/tasks";
  const status = formData.get("status") === "done" ? "done" : "open";
  if (!UUID.test(id)) redirect(returnTo);
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ status }).eq("id", id).select("id").single();
  const hash = returnTo === "/tasks" ? "" : "#tasks";
  if (error) redirect(`${returnTo}?error=${encodeURIComponent(friendlyError(error.message, error.code))}${hash}`);
  refresh(returnTo);
  redirect(`${returnTo}?ok=${status === "done" ? "done" : "reopened"}${hash}`);
}
