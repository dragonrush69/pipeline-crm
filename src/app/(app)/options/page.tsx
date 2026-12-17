"use client";

import { clientPage, redirect } from "@/lib/runtime";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight, ListChecks, ListOrdered, Snowflake, Users } from "lucide-react";
import { Card, Notice, PageHeader } from "@/components/page";
import { FormMessage, SubmitButton } from "@/components/ui-kit";
import { inputClass, buttonClass, selectClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { getStages, getSteps } from "@/lib/deals";
import { getTimeZone } from "@/lib/time-zone";
import { formatWhen } from "@/lib/domain/time";
import { SalesStepsCard } from "./sales-steps";
import { addOption, cancelInvitation, setGoingColdDays, inviteSalesPerson, moveOption, renameOption, setOptionActive, setUserActive } from "./actions";

const LISTS = [
  { key: "company_size", title: "Company size", hint: "Number of people. Used on company records.", example: "e.g. 5,001+" },
  { key: "lead_source", title: "Lead sources", hint: "Where a lead or contact came from.", example: "e.g. Trade show" },
  { key: "unqualified_reason", title: "Unqualified reasons", hint: "Why a lead was ruled out. Picked when marking a lead Unqualified.", example: "e.g. Too small" },
  { key: "loss_reason", title: "Deal loss reasons", hint: "Why a deal was lost. Picked when marking a deal Lost.", example: "e.g. Timing" },
] as const;
const ROLE_LABEL: Record<string, string> = { rep: "Sales Rep", manager: "Sales Manager" };
const SECTION_TITLE: Record<string, string> = {
  ...Object.fromEntries(LISTS.map((l) => [l.key, l.title])),
  "sales-steps": "Sales steps",
  "going-cold": "Going cold",
  "sales-people": "Sales people",
};
const SECTION_KEYS = Object.keys(SECTION_TITLE);

/** F-070 / F-071: admin-only settings for dropdowns and sales people. */
async function OptionsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; section?: string }> }) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  const { ok, error, section: requested } = await searchParams;
  // Old links pointed at a section with #anchor; send them to its page.
  const fromHash = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
  if (!requested && SECTION_KEYS.includes(fromHash)) redirect(`/options?section=${fromHash}`);
  const section = SECTION_KEYS.includes(requested ?? "") ? requested! : "";
  const supabase = await createClient();

  const [options, people, invites, teams, setting, stages, steps, signIns] = await Promise.all([
    supabase.from("option_values").select("id, list_key, label, position, is_active").order("position"),
    supabase.from("profiles").select("id, full_name, email, role, is_active, team:teams(name)").in("role", ["rep", "manager"]).order("full_name"),
    supabase.from("invitations").select("id, full_name, email, role, team:teams(name)").is("accepted_at", null).in("role", ["rep", "manager"]).order("created_at"),
    supabase.from("teams").select("id, name").order("name"),
    supabase.from("app_settings").select("value").eq("key", "going_cold_days").maybeSingle(),
    getStages(supabase),
    getSteps(supabase, true),
    supabase.rpc("sign_in_summary"),
  ]);
  // F-094: when each sales person last signed in.
  const tz = await getTimeZone();
  const lastSignIn = new Map(((signIns.data ?? []) as { user_id: string; last_sign_in: string | null }[]).map((s) => [s.user_id, s.last_sign_in]));

  return (
    <div className="space-y-6">
      {section ? (
        <PageHeader title={SECTION_TITLE[section]} back={{ href: "/options", label: "Miscellaneous options" }} />
      ) : (
        <PageHeader title="Miscellaneous options" subtitle="Dropdown choices, sales steps and sales people. Only admins can change these." />
      )}
      {ok && <Notice>{ok}</Notice>}
      <FormMessage message={error} />

      {!section && (
        <nav aria-label="Options">
          <ul className="grid gap-3 md:grid-cols-2">
            {[
              ...LISTS.map((l) => ({
                key: l.key, title: l.title, hint: l.hint, icon: ListOrdered,
                summary: `${(options.data ?? []).filter((o) => o.list_key === l.key && o.is_active).length} choices`,
              })),
              { key: "sales-steps", title: "Sales steps", hint: "The checklist for each deal stage.", icon: ListChecks, summary: `${steps.filter((st) => st.is_active).length} steps` },
              { key: "going-cold", title: "Going cold", hint: "When a lead counts as going cold.", icon: Snowflake, summary: `After ${setting.data?.value ?? 14} days` },
              { key: "sales-people", title: "Sales people", hint: "Who can be a Sales Contact, and invitations.", icon: Users, summary: `${(people.data ?? []).filter((p) => p.is_active).length} active · ${(invites.data ?? []).length} invited` },
            ].map((item) => (
              <li key={item.key}>
                <Link
                  href={`/options?section=${item.key}`}
                  className="flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-slate-300 active:bg-slate-50"
                  data-testid="options-menu-item"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <item.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold text-slate-900">{item.title}</span>
                    <span className="block text-sm text-slate-600">{item.hint}</span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-slate-600">{item.summary}</span>
                  <ChevronRight className="size-5 shrink-0 text-slate-500" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {LISTS.filter((l) => l.key === section).map((list) => {
        const rows = (options.data ?? []).filter((o) => o.list_key === list.key);
        return (
          <div id={list.key} key={list.key} className="scroll-mt-24">
            <Card title={list.title}>
              <p className="-mt-2 mb-4 text-slate-500">{list.hint}</p>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {rows.map((o, i) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-2 p-3" data-testid="option-row">
                    <form action={renameOption} className="flex min-w-0 flex-1 basis-56 items-center gap-2">
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="list" value={list.key} />
                      <label className="sr-only" htmlFor={`opt-${o.id}`}>Option name</label>
                      <input id={`opt-${o.id}`} name="label" defaultValue={o.label} className={cn(inputClass, !o.is_active && "text-slate-500 line-through")} />
                      <SubmitButton variant="secondary">Save</SubmitButton>
                    </form>
                    {!o.is_active && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">Retired</span>}
                    <div className="flex items-center gap-1">
                      <form action={moveOption}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="list" value={list.key} />
                        <input type="hidden" name="direction" value="up" />
                        <button type="submit" disabled={i === 0} aria-label={`Move ${o.label} up`} className={cn(buttonClass("secondary"), "px-0")}>
                          <ArrowUp className="size-5" />
                        </button>
                      </form>
                      <form action={moveOption}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="list" value={list.key} />
                        <input type="hidden" name="direction" value="down" />
                        <button type="submit" disabled={i === rows.length - 1} aria-label={`Move ${o.label} down`} className={cn(buttonClass("secondary"), "px-0")}>
                          <ArrowDown className="size-5" />
                        </button>
                      </form>
                      <form action={setOptionActive}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="list" value={list.key} />
                        <input type="hidden" name="active" value={String(!o.is_active)} />
                        <SubmitButton variant={o.is_active ? "danger" : "secondary"}>{o.is_active ? "Retire" : "Restore"}</SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              <form action={addOption} className="mt-4 flex flex-wrap items-end gap-2">
                <input type="hidden" name="list" value={list.key} />
                <div className="min-w-0 flex-1 basis-56">
                  <label htmlFor={`add-${list.key}`} className="mb-1.5 block text-sm font-semibold text-slate-700">New option</label>
                  <input id={`add-${list.key}`} name="label" placeholder={list.example} className={inputClass} />
                </div>
                <SubmitButton>Add option</SubmitButton>
              </form>
            </Card>
          </div>
        );
      })}

      {section === "sales-steps" && <SalesStepsCard stages={stages} steps={steps} />}

      {section === "going-cold" && (
      <div id="going-cold" className="scroll-mt-24">
        <Card title="Going cold">
          <p className="-mt-2 mb-4 text-slate-500">
            A lead is going cold when it has no next step due within this many days, or nothing has been logged for this long.
          </p>
          <form action={setGoingColdDays} className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <label htmlFor="going-cold-days" className="mb-1.5 block text-sm font-semibold text-slate-700">Days</label>
              <input id="going-cold-days" name="days" type="number" inputMode="numeric" min={1} max={90} defaultValue={setting.data?.value ?? 14} className={inputClass} />
            </div>
            <SubmitButton>Save</SubmitButton>
          </form>
        </Card>
      </div>
      )}

      {section === "sales-people" && (
      <div id="sales-people" className="scroll-mt-24">
        <Card title="Sales people">
          <p className="-mt-2 mb-4 text-slate-500">
            Sales people sign in with Google and can be picked as a company&apos;s Sales Contact. Adding someone sends them an invitation.
          </p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(people.data ?? []).map((p) => {
              const team = (p.team as unknown as { name: string } | null)?.name;
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4" data-testid="sales-person">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className={cn("font-semibold text-slate-900", !p.is_active && "text-slate-500")}>{p.full_name ?? p.email}</p>
                    <p className="truncate text-sm text-slate-500">{p.email}</p>
                    <p className="text-sm text-slate-500" data-testid="last-signed-in">
                      Last signed in: {lastSignIn.get(p.id) ? formatWhen(new Date(lastSignIn.get(p.id)!), tz) : "never"}
                    </p>
                  </div>
                  <span className="text-sm text-slate-600">{ROLE_LABEL[p.role]}{team ? ` · ${team}` : ""}</span>
                  <span className={cn("rounded-full px-3 py-1 text-sm font-medium", p.is_active ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600")}>
                    {p.is_active ? "Active" : "Deactivated"}
                  </span>
                  <form action={setUserActive}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="active" value={String(!p.is_active)} />
                    <SubmitButton variant={p.is_active ? "danger" : "secondary"}>{p.is_active ? "Deactivate" : "Reactivate"}</SubmitButton>
                  </form>
                </li>
              );
            })}
            {(invites.data ?? []).map((inv) => {
              const team = (inv.team as unknown as { name: string } | null)?.name;
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4" data-testid="sales-person">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold text-slate-900">{inv.full_name ?? inv.email}</p>
                    <p className="truncate text-sm text-slate-500">{inv.email}</p>
                  </div>
                  <span className="text-sm text-slate-600">{ROLE_LABEL[inv.role]}{team ? ` · ${team}` : ""}</span>
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-800">Invited</span>
                  <form action={cancelInvitation}>
                    <input type="hidden" name="id" value={inv.id} />
                    <SubmitButton variant="secondary">Cancel invite</SubmitButton>
                  </form>
                </li>
              );
            })}
          </ul>

          <form action={inviteSalesPerson} className="mt-6 grid gap-4 rounded-xl bg-slate-50 p-4 md:grid-cols-2">
            <h3 className="text-lg font-bold text-slate-900 md:col-span-2">Add a sales person</h3>
            <div className="space-y-1.5">
              <label htmlFor="sp-name" className="block text-sm font-semibold text-slate-700">Full name</label>
              <input id="sp-name" name="fullName" autoComplete="off" className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sp-email" className="block text-sm font-semibold text-slate-700">Google email</label>
              <input id="sp-email" name="email" type="email" inputMode="email" autoComplete="off" className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sp-role" className="block text-sm font-semibold text-slate-700">Role</label>
              <select id="sp-role" name="role" defaultValue="rep" className={selectClass}>
                <option value="rep">Sales Rep</option>
                <option value="manager">Sales Manager</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sp-team" className="block text-sm font-semibold text-slate-700">Team</label>
              <select id="sp-team" name="teamId" className={selectClass}>
                <option value="">No team</option>
                {(teams.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <SubmitButton>Send invitation</SubmitButton>
            </div>
          </form>
        </Card>
      </div>
      )}
    </div>
  );
}

export default clientPage(OptionsPage, "Miscellaneous options");
