"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Card, Notice, PageHeader } from "@/components/page";
import { FormMessage } from "@/components/ui-kit";
import { TaskForm } from "@/components/tracking/task-form";
import { TaskList } from "@/components/tracking/task-list";
import { TRACKING_MESSAGES } from "@/components/tracking/tracking-section";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { getSalesPeople } from "@/lib/data";
import { getTimeZone } from "@/lib/time-zone";
import { TASK_SELECT, type TaskRow } from "@/lib/tracking";
import { groupTasks } from "@/lib/domain/tasks";
import { cn } from "@/lib/utils";

const GROUPS = [
  { key: "overdue", title: "Overdue" },
  { key: "today", title: "Today" },
  { key: "upcoming", title: "Upcoming" },
] as const;

/** F-050 / F-051: My tasks, grouped into Overdue, Today, Upcoming and Done. Managers can see their team's. */
async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; ok?: string; error?: string }> }) {
  const user = (await getCurrentUser())!;
  const { view, ok, error } = await searchParams;
  const canSeeTeam = user.role === "manager" || user.role === "admin";
  const team = (canSeeTeam && view === "team") || user.role === "viewer";
  const supabase = await createClient();
  const tz = await getTimeZone();
  const now = new Date();
  const since = new Date(now.getTime() - 14 * 864e5).toISOString();

  let open = supabase.from("tasks").select(TASK_SELECT).eq("status", "open").is("deleted_at", null).order("due_at", { ascending: true, nullsFirst: false }).limit(300);
  let done = supabase.from("tasks").select(TASK_SELECT).eq("status", "done").is("deleted_at", null).gte("completed_at", since).order("completed_at", { ascending: false }).limit(50);
  if (!team) {
    open = open.eq("owner_id", user.id);
    done = done.eq("owner_id", user.id);
  }
  const [openRes, doneRes, assignees] = await Promise.all([open, done, canSeeTeam ? getSalesPeople(supabase, user) : Promise.resolve([])]);
  const openTasks = ((openRes.data ?? []) as unknown as TaskRow[]).map((t) => ({ ...t, dueAt: t.due_at ? new Date(t.due_at) : null }));
  const groups = groupTasks(openTasks, now, tz);
  const doneTasks = (doneRes.data ?? []) as unknown as TaskRow[];
  const editable = user.role !== "viewer";
  const message = ok ? TRACKING_MESSAGES[ok] : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        subtitle={`${openTasks.length} open${groups.overdue.length ? ` · ${groups.overdue.length} overdue` : ""}`}
      />
      {message && <Notice>{message}</Notice>}
      <FormMessage message={error} />

      {canSeeTeam && (
        <nav aria-label="Whose tasks" className="flex flex-wrap gap-2">
          {[
            { href: "/tasks", label: "Mine", on: !team },
            { href: "/tasks?view=team", label: user.role === "admin" ? "Everyone" : "My team", on: team },
          ].map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.on ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full border px-4 font-semibold", t.on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}

      {editable && (
        <details className="rounded-2xl border border-slate-200 bg-white">
          <summary className="flex min-h-14 cursor-pointer items-center px-5 text-lg font-semibold text-slate-900">New task</summary>
          <div className="border-t border-slate-200 p-5">
            <TaskForm returnTo="/tasks" submitLabel="Add task" assignees={assignees} />
          </div>
        </details>
      )}

      {GROUPS.map((g) => (
        <section key={g.key} aria-label={g.title} data-testid={`group-${g.key}`}>
          <Card title={`${g.title} (${groups[g.key].length})`}>
            {groups[g.key].length === 0 ? (
              <p className="text-slate-500">{g.key === "overdue" ? "Nothing overdue." : g.key === "today" ? "Nothing else due today." : "Nothing coming up."}</p>
            ) : (
              <TaskList tasks={groups[g.key]} tz={tz} now={now} userId={user.id} returnTo="/tasks" editable={editable} showRecord />
            )}
          </Card>
        </section>
      ))}

      <section aria-label="Done" data-testid="group-done">
        <Card title={`Done in the last 14 days (${doneTasks.length})`}>
          {doneTasks.length === 0 ? (
            <p className="text-slate-500">Nothing ticked off yet.</p>
          ) : (
            <TaskList tasks={doneTasks} tz={tz} now={now} userId={user.id} returnTo="/tasks" editable={editable} showRecord />
          )}
        </Card>
      </section>
    </div>
  );
}

export default clientPage(TasksPage, "Tasks");
