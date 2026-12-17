"use client";

import Link from "next/link";
import { LogIn, MonitorSmartphone } from "lucide-react";
import { clientPage, redirect } from "@/lib/runtime";
import { Card, Empty, PageHeader } from "@/components/page";
import { buttonClass, inputClass, selectClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { getTimeZone } from "@/lib/time-zone";
import { addDays, daysAgoIn, formatWhen, zonedToUtc } from "@/lib/domain/time";
import { UUID } from "@/lib/data";
import { cn } from "@/lib/utils";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ROLE_LABEL: Record<string, string> = { admin: "Admin", manager: "Sales Manager", rep: "Sales Rep", viewer: "Viewer" };
const METHOD_LABEL: Record<string, string> = { google: "Google", test: "Test sign-in" };

interface Person {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  is_active: boolean;
  team: { name: string } | null;
}
interface Summary {
  user_id: string;
  last_sign_in: string | null;
  last_active: string | null;
  sign_ins_30d: number;
}
interface Event {
  id: number;
  occurred_at: string;
  actor_id: string | null;
  action: "sign_in" | "app_open";
  new_data: { method?: string } | null;
}

/** F-094: who signed in, when they were last active, and the sign-in history. Admins only. */
async function SignInsPage({ searchParams }: { searchParams: Promise<{ person?: string; from?: string; to?: string; opens?: string }> }) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  const params = await searchParams;
  const person = UUID.test(params.person ?? "") ? params.person! : "";
  const from = DAY.test(params.from ?? "") ? params.from! : "";
  const to = DAY.test(params.to ?? "") ? params.to! : "";
  const opens = params.opens === "1";
  const tz = await getTimeZone();
  const now = new Date();
  const supabase = await createClient();

  let history = supabase
    .from("audit_log")
    .select("id, occurred_at, actor_id, action, new_data")
    .in("action", opens ? ["sign_in", "app_open"] : ["sign_in"])
    .order("occurred_at", { ascending: false })
    .limit(200);
  if (person) history = history.eq("actor_id", person);
  if (from) history = history.gte("occurred_at", zonedToUtc(`${from}T00:00`, tz).toISOString());
  if (to) history = history.lt("occurred_at", zonedToUtc(`${addDays(to, 1)}T00:00`, tz).toISOString());

  const [peopleRes, summaryRes, invitesRes, historyRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, is_active, team:teams(name)").order("full_name"),
    supabase.rpc("sign_in_summary"),
    supabase.from("invitations").select("id, full_name, email, role").is("accepted_at", null).order("created_at"),
    history,
  ]);
  const people = (peopleRes.data ?? []) as unknown as Person[];
  const summary = new Map(((summaryRes.data ?? []) as Summary[]).map((s) => [s.user_id, s]));
  const invites = invitesRes.data ?? [];
  const events = (historyRes.data ?? []) as Event[];
  const nameOf = new Map(people.map((p) => [p.id, p.full_name ?? p.email]));
  const when = (iso: string | null | undefined) => (iso ? formatWhen(new Date(iso), tz, now) : "Never");
  const filtered = Boolean(person || from || to);

  // People who've gone quiet longest come first, so they're easy to spot.
  const sorted = [...people].sort((a, b) => {
    const la = summary.get(a.id)?.last_active ?? "";
    const lb = summary.get(b.id)?.last_active ?? "";
    return la === lb ? (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email) : lb.localeCompare(la);
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Sign-ins" subtitle="Who has signed in and when they last used the app. Only admins can see this." />

      <Card title={`People (${people.length + invites.length})`}>
        <p className="-mt-2 mb-4 text-slate-500">
          <strong className="text-slate-700">Last active</strong> counts signing in or opening the app while already signed in.
        </p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-testid="people">
          {sorted.map((p) => {
            const s = summary.get(p.id);
            return (
              <li key={p.id} className="grid gap-x-4 gap-y-2 p-4 md:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] md:items-center" data-testid="person">
                <div className="min-w-0">
                  <p className={cn("font-semibold text-slate-900", !p.is_active && "text-slate-500")}>
                    {p.full_name ?? p.email}
                    {!p.is_active && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Deactivated</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {ROLE_LABEL[p.role] ?? p.role}
                    {p.team ? ` · ${p.team.name}` : ""}
                  </p>
                </div>
                <p className="text-sm">
                  <span className="block text-slate-500">Last signed in</span>
                  <span className="font-medium text-slate-800" data-testid="last-sign-in">{when(s?.last_sign_in)}</span>
                </p>
                <p className="text-sm">
                  <span className="block text-slate-500">Last active</span>
                  <span className="font-medium text-slate-800" data-testid="last-active">
                    {s?.last_active ? `${daysAgoIn(new Date(s.last_active), tz, now).replace(/^./, (c) => c.toUpperCase())}` : "Never"}
                  </span>
                </p>
                <Link
                  href={`/sign-ins?person=${p.id}#history`}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-slate-700 underline"
                  aria-label={`Sign-in history for ${p.full_name ?? p.email}`}
                >
                  {s?.sign_ins_30d ? `${s.sign_ins_30d} in 30 days` : "History"}
                </Link>
              </li>
            );
          })}
          {invites.map((inv) => (
            <li key={inv.id} className="grid gap-x-4 gap-y-2 p-4 md:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] md:items-center" data-testid="person">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{inv.full_name ?? inv.email}</p>
                <p className="truncate text-sm text-slate-500">{ROLE_LABEL[inv.role] ?? inv.role} · {inv.email}</p>
              </div>
              <p className="text-sm md:col-span-3">
                <span className="rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-800">Invited · hasn&apos;t signed in yet</span>
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <div id="history" className="scroll-mt-24">
        <Card title="History">
          <form className="mb-4 grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end" aria-label="Filter history">
            <div className="space-y-1.5">
              <label htmlFor="person" className="block text-sm font-semibold text-slate-700">Person</label>
              <select id="person" name="person" defaultValue={person} className={selectClass}>
                <option value="">Everyone</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="from" className="block text-sm font-semibold text-slate-700">From</label>
              <input id="from" name="from" type="date" defaultValue={from} className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="to" className="block text-sm font-semibold text-slate-700">To</label>
              <input id="to" name="to" type="date" defaultValue={to} className={inputClass} />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 md:col-span-3">
              <input type="checkbox" name="opens" value="1" defaultChecked={opens} className="size-5 accent-slate-900" />
              <span className="font-medium text-slate-700">Include app opens</span>
            </label>
            <div className="flex gap-2 md:row-start-2 md:col-start-4">
              <button type="submit" className={buttonClass("secondary")}>Show</button>
              {(filtered || opens) && <Link href="/sign-ins#history" className={buttonClass("secondary")}>Clear</Link>}
            </div>
          </form>

          {events.length === 0 ? (
            <Empty>{filtered ? "No sign-ins match." : "Nobody has signed in yet."}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-testid="history">
              {events.map((e) => {
                const Icon = e.action === "sign_in" ? LogIn : MonitorSmartphone;
                return (
                  <li key={e.id} className="flex items-center gap-4 p-4" data-testid="sign-in-event">
                    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", e.action === "sign_in" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700")}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{(e.actor_id && nameOf.get(e.actor_id)) ?? "Unknown user"}</p>
                      <p className="text-sm text-slate-500">
                        {e.action === "sign_in" ? `Signed in${e.new_data?.method ? ` with ${METHOD_LABEL[e.new_data.method] ?? e.new_data.method}` : ""}` : "Opened the app"}
                      </p>
                    </div>
                    <time className="shrink-0 text-right text-sm text-slate-600" dateTime={e.occurred_at}>
                      {formatWhen(new Date(e.occurred_at), tz, now)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
          {events.length === 200 && <p className="mt-3 text-sm text-slate-500">Showing the latest 200. Narrow the dates to see older ones.</p>}
        </Card>
      </div>
    </div>
  );
}

export default clientPage(SignInsPage, "Sign-ins");
