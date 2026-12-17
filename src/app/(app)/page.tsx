"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { AlertCircle, CalendarClock, Phone, Mail, Users, StickyNote, Sparkles, Plus, Snowflake } from "lucide-react";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { formatUsd, weightedValue } from "@/lib/domain/pipeline";
import { groupTasks } from "@/lib/domain/tasks";
import { daysAgoIn, formatWhen } from "@/lib/domain/time";
import { getTimeZone } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

type Named = { name: string } | null;
interface TaskRow {
  id: string;
  title: string;
  due_at: string | null;
  status: "open" | "done";
  priority: "low" | "normal" | "high";
  company: Named;
  deal: Named;
  lead: Named;
  contact: { first_name: string; last_name: string } | null;
}

const ACTIVITY_ICONS = { call: Phone, email: Mail, meeting: Users, note: StickyNote } as const;

/** F-052: "Today at a glance". */
async function SummaryPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = (await getCurrentUser())!;
  const { view } = await searchParams;
  const canSeeTeam = user.role !== "rep";
  const teamView = user.role === "viewer" || (canSeeTeam && view === "team");
  const supabase = await createClient();
  // "Mine" filters by owner; the team view relies on Row Level Security to limit rows to the team (F-003).
  const ownerFilter: Record<string, string> = teamView ? {} : { owner_id: user.id };

  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const tz = await getTimeZone();
  const [tasksRes, dealsRes, leadsRes, activitiesRes, coldRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, due_at, status, priority, company:companies(name), deal:deals(name), lead:leads(name), contact:contacts(first_name, last_name)")
      .eq("status", "open")
      .match(ownerFilter)
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(200),
    supabase.from("deals").select("id, value, stage:pipeline_stages!inner(kind, probability)").eq("stage.kind", "open").match(ownerFilter),
    supabase.from("contacts").select("id", { count: "exact", head: true }).not("lead_status", "is", null).is("deleted_at", null).gte("created_at", weekAgo).match(ownerFilter),
    supabase.from("activities").select("id, type, subject, occurred_at").match(teamView ? {} : { logged_by: user.id }).order("occurred_at", { ascending: false }).limit(10),
    // F-044: leads going cold
    supabase
      .from("contacts")
      .select("id, first_name, last_name, last_activity_at, company:companies!contacts_company_id_fkey(name)", { count: "exact" })
      .eq("going_cold", true)
      .is("deleted_at", null)
      .match(ownerFilter)
      .order("created_at", { ascending: true })
      .limit(5),
  ]);

  const now = new Date();
  const tasks = ((tasksRes.data ?? []) as unknown as TaskRow[]).map((t) => ({ ...t, dueAt: t.due_at ? new Date(t.due_at) : null }));
  const groups = groupTasks(tasks, now, tz);
  const cold = (coldRes.data ?? []) as unknown as { id: string; first_name: string; last_name: string; last_activity_at: string | null; company: { name: string } | null }[];
  const deals = (dealsRes.data ?? []) as unknown as { value: number; stage: { probability: number } }[];
  const openValue = deals.reduce((s, d) => s + Number(d.value), 0);
  const weighted = deals.reduce((s, d) => s + weightedValue(Number(d.value), d.stage.probability), 0);
  const nextUp = [...groups.overdue, ...groups.today, ...groups.upcoming].slice(0, 6);
  const activities = activitiesRes.data ?? [];
  const firstName = user.fullName?.split(" ")[0] ?? user.email.split("@")[0];

  return (
    <div className="space-y-8">
      <header className="rounded-3xl border border-slate-200 bg-white px-6 py-6 md:px-8">
        <p className="text-right text-lg text-slate-500">
          Welcome <span className="font-bold text-slate-900">{firstName}</span>
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900 md:text-5xl">Summary</h1>
        <p className="mt-1 text-lg text-slate-500">Today at a glance</p>
      </header>

      {canSeeTeam && user.role !== "viewer" && (
        <div role="tablist" aria-label="Whose figures" className="grid grid-cols-2 rounded-2xl bg-slate-200/70 p-1.5 md:max-w-md">
          <TabLink href="/" active={!teamView} label="Mine" />
          <TabLink href="/?view=team" active={teamView} label={user.role === "admin" ? "Everyone" : "My team"} />
        </div>
      )}

      <details className="group relative">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-center gap-3 rounded-2xl bg-slate-900 text-lg font-semibold text-white hover:bg-slate-800 [&::-webkit-details-marker]:hidden">
          <Plus className="size-6 text-amber-400" aria-hidden /> Quick add
        </summary>
        <div className="absolute inset-x-0 top-full z-20 mt-2 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg md:grid-cols-4">
          {[
            ["/activities", "Log activity"],
            ["/leads/new", "New lead"],
            ["/tasks", "New task"],
            ["/deals", "New deal"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="flex min-h-12 items-center justify-center rounded-xl font-medium text-slate-700 hover:bg-slate-100">
              {label}
            </Link>
          ))}
        </div>
      </details>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatTile href="/tasks" value={groups.today.length} label="Tasks due today" testId="tile-today" />
        <StatTile href="/tasks" value={groups.overdue.length} label="Overdue tasks" alert={groups.overdue.length > 0} testId="tile-overdue" />
        <StatTile href="/deals" value={deals.length} label={`Open deals · ${formatUsd(openValue)}`} sub={`${formatUsd(weighted)} weighted`} testId="tile-deals" />
        <StatTile href="/leads" value={leadsRes.count ?? 0} label="New leads this week" testId="tile-leads" />
      </section>

      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="next-up">
          <h2 id="next-up" className="mb-3 text-2xl font-bold text-slate-900">Next up</h2>
          {nextUp.length === 0 ? (
            <EmptyCard text="Nothing due. Nice work." />
          ) : (
            <ul className="space-y-3">
              {nextUp.map((t) => {
                const overdue = groups.overdue.includes(t);
                const linked = t.deal?.name ?? t.company?.name ?? t.lead?.name ?? (t.contact ? `${t.contact.first_name} ${t.contact.last_name}`.trim() : null);
                return (
                  <li key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-lg font-semibold text-slate-900">{t.title}</p>
                      {linked && <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">{linked}</span>}
                    </div>
                    <p className={cn("mt-2 flex items-center gap-2 text-sm font-medium", overdue ? "text-red-700" : "text-emerald-700")}>
                      {overdue ? <AlertCircle className="size-4" aria-hidden /> : <CalendarClock className="size-4" aria-hidden />}
                      {t.dueAt ? `${overdue ? "Overdue · " : ""}${formatWhen(t.dueAt, tz, now)}` : "No due date"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-3 text-2xl font-bold text-slate-900">Recent activity</h2>
          {activities.length === 0 ? (
            <EmptyCard text="No activity logged yet." />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {activities.map((a) => {
                const Icon = ACTIVITY_ICONS[a.type as keyof typeof ACTIVITY_ICONS] ?? Sparkles;
                return (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-4">
                    <Icon className="size-5 text-slate-400" aria-hidden />
                    <span className="flex-1 font-medium text-slate-800">{a.subject}</span>
                    <time className="text-sm text-slate-500" dateTime={a.occurred_at}>
                      {formatWhen(new Date(a.occurred_at), tz, now, false)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="going-cold">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="going-cold" className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Snowflake className="size-6 text-sky-700" aria-hidden /> Going cold
          </h2>
          {(coldRes.count ?? 0) > 0 && (
            <Link href="/leads?cold=1" className="inline-flex min-h-11 items-center font-semibold text-slate-700 underline">
              See all {coldRes.count}
            </Link>
          )}
        </div>
        {cold.length === 0 ? (
          <EmptyCard text="Every lead has a next step. Nothing is going cold." />
        ) : (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white" data-testid="cold-list">
            {cold.map((c) => (
              <li key={c.id}>
                <Link href={`/contacts/view?id=${c.id}&next=lead#next-step`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                  <span className="font-semibold text-slate-900">
                    {`${c.first_name} ${c.last_name}`.trim()}
                    {c.company && <span className="font-normal text-slate-500"> · {c.company.name}</span>}
                  </span>
                  <span className="text-sm text-slate-500">
                    Last contact {c.last_activity_at ? daysAgoIn(new Date(c.last_activity_at), tz, now) : "never"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TabLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={active}
      className={cn(
        "flex min-h-12 items-center justify-center rounded-xl text-lg font-semibold",
        active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500",
      )}
    >
      {label}
    </Link>
  );
}

function StatTile(props: { href: string; value: number; label: string; sub?: string; alert?: boolean; testId: string }) {
  return (
    <Link
      href={props.href}
      data-testid={props.testId}
      className="flex min-h-32 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 active:bg-slate-50"
    >
      <span className={cn("text-4xl font-bold", props.alert ? "text-red-700" : "text-slate-900")}>{props.value}</span>
      <span>
        <span className="block text-base text-slate-600">{props.label}</span>
        {props.sub && <span className="block text-sm text-slate-500">{props.sub}</span>}
      </span>
    </Link>
  );
}

function EmptyCard({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">{text}</p>;
}

export default clientPage(SummaryPage, "Summary");
