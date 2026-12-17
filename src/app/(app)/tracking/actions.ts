import { action, redirect, revalidatePath, withParams } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/client";
import { getTimeZone } from "@/lib/time-zone";
import { UUID } from "@/lib/data";
import { fieldErrors, formValues, friendlyError } from "@/lib/domain/records";
import { activitySchema, dueLocal, safeReturnTo, taskSchema } from "@/lib/domain/activities";
import { zonedToUtc } from "@/lib/domain/time";
import type { FormState } from "../companies/actions";

/** The record a form is about: a deal, contact or company (leads are contacts, D-024). */
function about(formData: FormData) {
  const id = (k: string) => {
    const v = String(formData.get(k) ?? "");
    return UUID.test(v) ? v : null;
  };
  const deal = id("dealId");
  // On a deal, the database fills in its contact and company.
  return deal ? { deal_id: deal } : { contact_id: id("contactId"), company_id: id("companyId") };
}
const aboutSomething = (t: ReturnType<typeof about>) => Object.values(t).some(Boolean);

function refresh(returnTo: string) {
  revalidatePath(returnTo);
  revalidatePath("/leads");
  revalidatePath("/tasks");
  revalidatePath("/activities");
  revalidatePath("/deals");
  revalidatePath("/");
}

/** F-040: log a call, email, meeting or note, then offer the next step (F-043). */
async function _logActivity(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["type", "subject", "details", "outcome", "occurredAt", "duration"]);
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? ""));
  const target = about(formData);
  if (!returnTo || !aboutSomething(target)) return { message: "Something went wrong. Please reload the page.", values };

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
  redirect(withParams(`${returnTo}#next-step`, `ok=logged&next=${a.type}`));
}

/** F-050 / F-043: add a task (or the next step) to a record or to My tasks. */
async function _addTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["title", "dueDate", "dueTime", "priority", "assigneeId"]);
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? ""));
  if (!returnTo) return { message: "Something went wrong. Please reload the page.", values };
  const parsed = taskSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields.", values };
  const t = parsed.data;
  const local = dueLocal(t);
  const tz = await getTimeZone();
  const target = about(formData);
  const stepId = String(formData.get("salesStepId") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    title: t.title,
    due_at: local ? zonedToUtc(local, tz).toISOString() : null,
    priority: t.priority,
    ...target,
    ...("deal_id" in target && UUID.test(stepId) ? { sales_step_id: stepId } : {}),
    ...(t.assigneeId ? { owner_id: t.assigneeId } : {}),
  });
  if (error) return { message: friendlyError(error.message, error.code), values };
  refresh(returnTo);
  redirect(withParams(`${returnTo}#tasks`, "ok=task"));
}

/** F-050: tick a task off, or reopen it. */
async function _setTaskStatus(formData: FormData) {
  const id = String(formData.get("id"));
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? "")) ?? "/tasks";
  const status = formData.get("status") === "done" ? "done" : "open";
  if (!UUID.test(id)) redirect(returnTo);
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").update({ status }).eq("id", id).select("id").single();
  const hash = returnTo === "/tasks" ? "" : "#tasks";
  if (error) redirect(withParams(`${returnTo}${hash}`, `error=${encodeURIComponent(friendlyError(error.message, error.code))}`));
  refresh(returnTo);
  redirect(withParams(`${returnTo}${hash}`, `ok=${status === "done" ? "done" : "reopened"}`));
}

// Browser versions of the save functions (D-029).
export const logActivity = action(_logActivity);
export const addTask = action(_addTask);
export const setTaskStatus = action(_setTaskStatus);
