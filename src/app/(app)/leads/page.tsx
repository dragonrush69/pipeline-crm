"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Plus, Search, Snowflake } from "lucide-react";
import { Empty, PageHeader } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { buttonClass, inputClass, selectClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, contactSearchFilter, getOptions, getSalesPeople } from "@/lib/data";
import { personName, searchTerm } from "@/lib/domain/records";
import { LEAD_STATUSES, LEAD_STATUS_LABEL, type LeadStatus } from "@/lib/domain/leads";
import { daysAgoIn, formatWhen } from "@/lib/domain/time";
import { getTimeZone } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

interface Row {
  id: string;
  first_name: string;
  last_name: string;
  job_title: string | null;
  email: string | null;
  lead_status: LeadStatus;
  created_at: string;
  lead_status_changed_at: string | null;
  company: { id: string; name: string } | null;
  source: { label: string } | null;
  reason: { label: string } | null;
  owner: { full_name: string | null; email: string } | null;
  last_activity_at: string | null;
  going_cold: boolean;
  next_task: { title: string; due_at: string | null } | null;
}

type Params = { status?: string; q?: string; source?: string; owner?: string; cold?: string };

/** F-014: Prospect contacts at a lead stage, in tabs by status (D-024). */
async function LeadsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = (await getCurrentUser())!;
  const params = await searchParams;
  const status: LeadStatus = (LEAD_STATUSES as readonly string[]).includes(params.status ?? "") ? (params.status as LeadStatus) : "new";
  const term = searchTerm(params.q);
  const source = params.source && UUID.test(params.source) ? params.source : "";
  const owner = params.owner && UUID.test(params.owner) ? params.owner : "";
  const cold = params.cold === "1";
  const tz = await getTimeZone();
  const now = new Date();
  const supabase = await createClient();

  let query = supabase
    .from("contacts")
    .select(
      "id, first_name, last_name, job_title, email, lead_status, created_at, lead_status_changed_at, " +
        "company:companies!contacts_company_id_fkey(id, name), source:option_values!contacts_source_id_fkey(label), " +
        "reason:option_values!contacts_unqualified_reason_id_fkey(label), owner:profiles!contacts_owner_id_fkey(full_name, email), " +
        "last_activity_at, going_cold, next_task(title, due_at)",
    )
    .not("lead_status", "is", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (term) query = query.or(await contactSearchFilter(supabase, term));
  if (source) query = query.eq("source_id", source);
  if (owner) query = query.eq("owner_id", owner);

  const [{ data }, sources, salesPeople] = await Promise.all([
    query,
    getOptions(supabase, "lead_source"),
    user.role === "rep" ? Promise.resolve([]) : getSalesPeople(supabase, user),
  ]);
  const all = (data ?? []) as unknown as Row[];
  const counts = Object.fromEntries(LEAD_STATUSES.map((s) => [s, all.filter((r) => r.lead_status === s).length])) as Record<LeadStatus, number>;
  // From the Summary: every lead going cold, whatever its status.
  const allCold = cold && !params.status;
  const inStatus = allCold ? all.filter((r) => r.lead_status !== "unqualified") : all.filter((r) => r.lead_status === status);
  const coldCount = inStatus.filter((r) => r.going_cold).length;
  const rows = cold ? inStatus.filter((r) => r.going_cold) : inStatus;
  const filtered = !!(term || source || owner || cold);
  const qs = (extra: Record<string, string>) => new URLSearchParams({ ...(term && { q: term }), ...(source && { source }), ...(owner && { owner }), ...extra });
  const link = (s: LeadStatus) => `/leads?${qs({ status: s })}`;
  const tracked = status !== "unqualified";
  const lastContact = (r: Row) => (r.last_activity_at ? daysAgoIn(new Date(r.last_activity_at), tz, now) : "Never");
  const nextStep = (r: Row) =>
    r.next_task ? `${r.next_task.title}${r.next_task.due_at ? ` · ${formatWhen(new Date(r.next_task.due_at), tz, now, false)}` : ""}` : "None";
  const overdue = (r: Row) => !!r.next_task?.due_at && new Date(r.next_task.due_at) < now;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        subtitle="Prospects you haven't opened a deal with yet"
        action={user.role !== "viewer" && <ButtonLink href="/leads/new"><Plus className="size-5" aria-hidden /> New lead</ButtonLink>}
      />

      <nav aria-label="Lead status" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {LEAD_STATUSES.map((s) => (
          <Link
            key={s}
            href={link(s)}
            aria-current={s === status && !allCold ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold",
              s === status && !allCold ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {LEAD_STATUS_LABEL[s]}
            <span className={cn("rounded-full px-2 text-sm", s === status && !allCold ? "bg-white/20" : "bg-slate-100")} data-testid={`count-${s}`}>{counts[s]}</span>
          </Link>
        ))}
      </nav>

      {tracked && (
        <Link
          href={`/leads?${qs({ ...(allCold ? {} : { status }), ...(cold ? {} : { cold: "1" }) })}`}
          aria-current={cold ? "true" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-semibold",
            cold ? "border-sky-700 bg-sky-700 text-white" : "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100",
          )}
          data-testid="cold-filter"
        >
          <Snowflake className="size-4" aria-hidden /> {allCold ? "Showing every lead going cold" : cold ? "Showing going cold only" : `Going cold (${coldCount})`}
        </Link>
      )}

      <form role="search" className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
        {!allCold && <input type="hidden" name="status" value={status} />}
        {cold && <input type="hidden" name="cold" value="1" />}
        <div className="relative">
          <label htmlFor="q" className="sr-only">Search leads</label>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" aria-hidden />
          <input id="q" name="q" type="search" defaultValue={term} placeholder="Search by name, email or company" className={`${inputClass} pl-12`} />
        </div>
        <div>
          <label htmlFor="source" className="sr-only">Source</label>
          <select id="source" name="source" defaultValue={source} className={selectClass}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
        {salesPeople.length > 0 && (
          <div>
            <label htmlFor="owner" className="sr-only">Sales Contact</label>
            <select id="owner" name="owner" defaultValue={owner} className={selectClass}>
              <option value="">All Sales Contacts</option>
              {salesPeople.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex gap-2">
          <button type="submit" className={buttonClass("secondary")}>Filter</button>
          {filtered && <Link href={`/leads?status=${status}`} className={buttonClass("secondary")}>Clear</Link>}
        </div>
      </form>

      {rows.length === 0 ? (
        <Empty>
          {filtered ? "No leads match these filters." : status === "new" ? "No new leads. Add one with New lead." : `No ${LEAD_STATUS_LABEL[status].toLowerCase()} leads.`}
        </Empty>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Name</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Company</th>
                  {tracked ? (
                    <>
                      <th scope="col" className="px-5 py-3 font-semibold">Last contact</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Next step</th>
                    </>
                  ) : (
                    <th scope="col" className="px-5 py-3 font-semibold">Reason</th>
                  )}
                  <th scope="col" className="px-5 py-3 font-semibold">Sales Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50" data-testid="lead-row">
                    <td className="px-5 py-2">
                      <Link href={`/contacts/view?id=${r.id}`} className="flex min-h-11 flex-col justify-center font-semibold text-slate-900 hover:underline">
                        <span className="flex flex-wrap items-center gap-2">
                          {personName(r)}
                          {tracked && r.going_cold && <ColdBadge />}
                        </span>
                        {(r.job_title || r.email) && <span className="text-sm font-normal text-slate-500">{r.job_title ?? r.email}</span>}
                      </Link>
                    </td>
                    <td className="px-5 py-2 text-slate-700">{r.company?.name ?? "—"}</td>
                    {tracked ? (
                      <>
                        <td className="px-5 py-2 text-slate-700">{lastContact(r)}</td>
                        <td className={cn("px-5 py-2", r.next_task ? (overdue(r) ? "font-medium text-red-700" : "text-slate-700") : "text-slate-500 italic")}>{nextStep(r)}</td>
                      </>
                    ) : (
                      <td className="px-5 py-2 text-slate-700">{r.reason?.label ?? "—"}</td>
                    )}
                    <td className="px-5 py-2 text-slate-700">{r.owner?.full_name ?? r.owner?.email ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id} data-testid="lead-card">
                <Link href={`/contacts/view?id=${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-5 active:bg-slate-50">
                  <p className="flex flex-wrap items-center justify-between gap-2 text-lg font-semibold text-slate-900">
                    {personName(r)}
                    {tracked && r.going_cold && <ColdBadge />}
                  </p>
                  <p className="text-sm text-slate-600">{[r.job_title, r.company?.name].filter(Boolean).join(" · ") || "No company"}</p>
                  {tracked ? (
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <dt className="text-slate-500">Last contact</dt>
                        <dd className="font-medium text-slate-800">{lastContact(r)}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Next step</dt>
                        <dd className={cn("font-medium", r.next_task ? (overdue(r) ? "text-red-700" : "text-slate-800") : "text-slate-500 italic")}>{nextStep(r)}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">{r.reason?.label ?? "No reason"}</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** F-044. */
function ColdBadge() {
  return (
    <span data-testid="cold-badge" className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900">
      <Snowflake className="size-3" aria-hidden /> Going cold
    </span>
  );
}

export default clientPage(LeadsPage, "Leads");
