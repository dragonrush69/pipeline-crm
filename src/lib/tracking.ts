import type { SupabaseClient } from "@supabase/supabase-js";

// F-041 / F-050: what's happened and what's next for a deal, contact or company.

type Person = { full_name: string | null; email: string } | null;
export interface ActivityRow {
  id: string;
  type: "call" | "email" | "meeting" | "note";
  subject: string;
  details: string | null;
  outcome: string | null;
  occurred_at: string;
  duration_minutes: number | null;
  logged_by: Person;
  contact: { id: string; first_name: string; last_name: string } | null;
}
export interface EventRow { id: string; kind: string; summary: string; created_at: string; actor: Person }
export interface TaskRow {
  id: string;
  title: string;
  due_at: string | null;
  status: "open" | "done";
  priority: "low" | "normal" | "high";
  completed_at: string | null;
  owner_id: string;
  assignee: Person;
  contact: { id: string; first_name: string; last_name: string } | null;
  company: { id: string; name: string } | null;
  deal: { id: string; name: string } | null;
  sales_step_id: string | null;
}

export const ACTIVITY_SELECT =
  "id, type, subject, details, outcome, occurred_at, duration_minutes, logged_by:profiles!activities_logged_by_fkey(full_name, email), contact:contacts!activities_contact_id_fkey(id, first_name, last_name)";
export const TASK_SELECT =
  "id, title, due_at, status, priority, completed_at, owner_id, assignee:profiles!tasks_owner_id_fkey(full_name, email), contact:contacts!tasks_contact_id_fkey(id, first_name, last_name), company:companies!tasks_company_id_fkey(id, name), deal:deals!tasks_deal_id_fkey(id, name), sales_step_id";

export const personLabel = (p: Person) => p?.full_name ?? p?.email ?? "Someone";

export async function loadTracking(supabase: SupabaseClient, about: { contactId?: string; companyId?: string; dealId?: string }) {
  const [col, id] = about.dealId ? ["deal_id", about.dealId] : about.contactId ? ["contact_id", about.contactId] : ["company_id", about.companyId!];
  const [activities, events, openTasks, doneTasks] = await Promise.all([
    supabase.from("activities").select(ACTIVITY_SELECT).eq(col, id).is("deleted_at", null).order("occurred_at", { ascending: false }).limit(50),
    supabase.from("timeline_events").select("id, kind, summary, created_at, actor:profiles!timeline_events_actor_id_fkey(full_name, email)").eq(col, id).order("created_at", { ascending: false }).limit(50),
    supabase.from("tasks").select(TASK_SELECT).eq(col, id).eq("status", "open").is("deleted_at", null).order("due_at", { ascending: true, nullsFirst: false }).limit(50),
    supabase.from("tasks").select(TASK_SELECT).eq(col, id).eq("status", "done").is("deleted_at", null).order("completed_at", { ascending: false }).limit(5),
  ]);
  return {
    activities: (activities.data ?? []) as unknown as ActivityRow[],
    events: (events.data ?? []) as unknown as EventRow[],
    openTasks: (openTasks.data ?? []) as unknown as TaskRow[],
    doneTasks: (doneTasks.data ?? []) as unknown as TaskRow[],
  };
}
