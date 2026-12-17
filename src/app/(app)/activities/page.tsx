"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/page";
import { buttonClass, inputClass } from "@/components/styles";
import { ACTIVITY_ICON } from "@/components/tracking/quick-log";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { getTimeZone } from "@/lib/time-zone";
import { ACTIVITY_SELECT, personLabel, type ActivityRow } from "@/lib/tracking";
import { ACTIVITY_LABEL, ACTIVITY_TYPES } from "@/lib/domain/activities";
import { formatWhen, zonedToUtc, addDays } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** F-042: my recent activities, filtered by type and date. */
async function ActivitiesPage({ searchParams }: { searchParams: Promise<{ type?: string; from?: string; to?: string; view?: string }> }) {
  const user = (await getCurrentUser())!;
  const params = await searchParams;
  const type = (ACTIVITY_TYPES as readonly string[]).includes(params.type ?? "") ? params.type! : "";
  const from = DAY.test(params.from ?? "") ? params.from! : "";
  const to = DAY.test(params.to ?? "") ? params.to! : "";
  const canSeeTeam = user.role !== "rep";
  const team = (canSeeTeam && params.view === "team") || user.role === "viewer";
  const tz = await getTimeZone();
  const now = new Date();
  const supabase = await createClient();

  let q = supabase
    .from("activities")
    .select(ACTIVITY_SELECT + ", company:companies!activities_company_id_fkey(id, name)")
    .is("deleted_at", null)
    .order("occurred_at", { ascending: false })
    .limit(200);
  if (!team) q = q.eq("logged_by", user.id);
  if (type) q = q.eq("type", type);
  if (from) q = q.gte("occurred_at", zonedToUtc(`${from}T00:00`, tz).toISOString());
  if (to) q = q.lt("occurred_at", zonedToUtc(`${addDays(to, 1)}T00:00`, tz).toISOString());
  const { data } = await q;
  const rows = (data ?? []) as unknown as (ActivityRow & { company: { id: string; name: string } | null })[];
  const link = (extra: Record<string, string>) =>
    `/activities?${new URLSearchParams({ ...(type && { type }), ...(from && { from }), ...(to && { to }), ...(team && canSeeTeam && { view: "team" }), ...extra })}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Activities" subtitle={team ? "Calls, emails, meetings and notes your team logged" : "Calls, emails, meetings and notes you logged"} />
      <p className="text-slate-600">To log something, open the lead, contact or company it&apos;s about and use <strong>Log activity</strong>.</p>

      <nav aria-label="Activity type" className="flex flex-wrap gap-2">
        {[{ key: "", label: "All" }, ...ACTIVITY_TYPES.map((t) => ({ key: t, label: `${ACTIVITY_LABEL[t]}s` }))].map((t) => (
          <Link
            key={t.key}
            href={link({ type: t.key })}
            aria-current={t.key === type ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-full border px-4 font-semibold", t.key === type ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
          >
            {t.label}
          </Link>
        ))}
        {canSeeTeam && user.role !== "viewer" && (
          <Link href={team ? `/activities?${new URLSearchParams({ ...(type && { type }), ...(from && { from }), ...(to && { to }) })}` : link({ view: "team" })} className={cn(buttonClass("secondary"), "ml-auto")}>
            {team ? "Show only mine" : user.role === "admin" ? "Show everyone's" : "Show my team's"}
          </Link>
        )}
      </nav>

      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        {type && <input type="hidden" name="type" value={type} />}
        {team && canSeeTeam && <input type="hidden" name="view" value="team" />}
        <div className="space-y-1.5">
          <label htmlFor="from" className="block text-sm font-semibold text-slate-700">From</label>
          <input id="from" name="from" type="date" defaultValue={from} className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="to" className="block text-sm font-semibold text-slate-700">To</label>
          <input id="to" name="to" type="date" defaultValue={to} className={inputClass} />
        </div>
        <button type="submit" className={buttonClass("secondary")}>Show</button>
      </form>

      {rows.length === 0 ? (
        <Empty>No activities match.</Empty>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {rows.map((a) => {
            const Icon = ACTIVITY_ICON[a.type];
            const record = a.contact
              ? { href: `/contacts/view?id=${a.contact.id}`, label: `${a.contact.first_name} ${a.contact.last_name}`.trim() }
              : a.company
                ? { href: `/companies/view?id=${a.company.id}`, label: a.company.name }
                : null;
            return (
              <li key={a.id} className="flex gap-4 p-5" data-testid="activity">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                  <Icon className="size-5" aria-hidden />
                  <span className="sr-only">{ACTIVITY_LABEL[a.type]}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">
                    {a.subject}
                    {a.outcome && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700">{a.outcome}</span>}
                  </p>
                  <p className="text-sm text-slate-500">
                    {formatWhen(new Date(a.occurred_at), tz, now)}
                    {team ? ` · ${personLabel(a.logged_by)}` : ""}
                    {a.duration_minutes ? ` · ${a.duration_minutes} min` : ""}
                  </p>
                  {record && (
                    <Link href={record.href} className="inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline">{record.label}</Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default clientPage(ActivitiesPage, "Activities");
