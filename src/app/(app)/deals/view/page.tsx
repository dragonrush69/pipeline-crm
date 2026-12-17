"use client";

import Link from "next/link";
import { clientPage, notFound } from "@/lib/runtime";
import { Building2, CalendarClock, Check, Pencil, Trophy, User } from "lucide-react";
import { Card, Notice, PageHeader } from "@/components/page";
import { ButtonLink, FormMessage, SubmitButton } from "@/components/ui-kit";
import { inputClass, selectClass } from "@/components/styles";
import { ConfidenceBadge, DealFlag, StageBadge } from "@/components/badges";
import { TRACKING_MESSAGES, TrackingSection } from "@/components/tracking/tracking-section";
import { TaskForm } from "@/components/tracking/task-form";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canEdit, getOptions } from "@/lib/data";
import { DEAL_SELECT, getStages, getSteps, getTicked, type DealRow } from "@/lib/deals";
import { getTimeZone } from "@/lib/time-zone";
import { personName } from "@/lib/domain/records";
import { CONFIDENCE_HINT, closeFlag, formatUsd, stepProgress, weightedValue } from "@/lib/domain/pipeline";
import { formatWhen, localDate } from "@/lib/domain/time";
import { personLabel } from "@/lib/tracking";
import { cn } from "@/lib/utils";
import { moveDealForm, toggleStep, updateForecast } from "../actions";
import { ConfidencePicker } from "../deal-form";

const MESSAGES: Record<string, string> = {
  created: "Deal created.",
  saved: "Changes saved.",
  forecast: "Close date and confidence updated.",
  ticked: "Step ticked.",
  unticked: "Step unticked.",
  ...TRACKING_MESSAGES,
};

const dateLabel = (d: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** F-031 – F-037: the deal page. */
async function DealPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; moved?: string; log?: string; next?: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { ok, error, moved, log, next } = await searchParams;
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const { data } = await supabase
    .from("deals")
    .select(`${DEAL_SELECT}, notes, lost_reason, created_at, loss:option_values!deals_loss_reason_id_fkey(label)`)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) notFound();
  const deal = data as unknown as DealRow & { notes: string | null; lost_reason: string | null; created_at: string; loss: { label: string } | null };
  const tz = await getTimeZone();
  const now = new Date();
  const today = localDate(now, tz);
  const editable = canEdit(user, deal);

  const [stages, allSteps, ticked, lossReasons, { data: stepTasks }] = await Promise.all([
    getStages(supabase),
    getSteps(supabase),
    getTicked(supabase, [deal.id]),
    editable ? getOptions(supabase, "loss_reason") : Promise.resolve([]),
    supabase.from("tasks").select("id, sales_step_id, due_at").eq("deal_id", deal.id).eq("status", "open").not("sales_step_id", "is", null).is("deleted_at", null),
  ]);
  const stage = stages.find((s) => s.id === deal.stage_id)!;
  const openStages = stages.filter((s) => s.kind === "open");
  const won = stages.find((s) => s.kind === "won");
  const lost = stages.find((s) => s.kind === "lost");
  const steps = allSteps.filter((s) => s.stage_id === stage.id);
  const tickedById = new Map(ticked.map((t) => [t.step_id, t]));
  const progress = stepProgress(steps, tickedById.keys());
  const earlier = ticked.filter((t) => !steps.some((s) => s.id === t.step_id));
  const taskByStep = new Map((stepTasks ?? []).map((t) => [t.sales_step_id as string, t]));
  const flag = closeFlag({ expectedClose: deal.expected_close_date, pushes: deal.close_date_pushes, kind: stage.kind }, today);
  const contactName = deal.contact ? personName(deal.contact) : null;
  const returnTo = `/deals/view?id=${deal.id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={deal.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StageBadge name={stage.name} kind={stage.kind} />
            <span className="font-semibold text-slate-800">{formatUsd(Number(deal.value))}</span>
            {deal.company?.name}
          </span>
        }
        back={{ href: "/deals", label: "Deals" }}
        action={editable && <ButtonLink href={`/deals/edit?id=${deal.id}`} variant="secondary"><Pencil className="size-4" aria-hidden /> Edit</ButtonLink>}
      />
      {ok && MESSAGES[ok] && <Notice>{MESSAGES[ok]}</Notice>}
      {moved && <Notice>{moved}</Notice>}
      <FormMessage message={error} />

      {/* F-032 / F-033 / F-036: where the deal is, and moving it on. */}
      <div id="stage" className="scroll-mt-24">
        <Card title="Stage">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Deal stages">
            {openStages.map((s) => {
              const isCurrent = s.id === stage.id;
              const done = stage.kind === "open" && s.position < stage.position;
              const style = cn(
                "flex min-h-12 w-full flex-col items-center justify-center rounded-xl border px-2 py-1 text-center font-semibold",
                isCurrent ? "border-slate-900 bg-slate-900 text-white" : done ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-600",
              );
              const inner = (
                <>
                  <span className="flex items-center gap-1">{done && <Check className="size-4" aria-hidden />}{s.name}</span>
                  <span className={cn("text-xs font-medium", isCurrent ? "text-slate-300" : "text-slate-500")}>{s.probability}%</span>
                </>
              );
              return (
                <li key={s.id} aria-current={isCurrent ? "step" : undefined}>
                  {editable && !isCurrent ? (
                    <form action={moveDealForm}>
                      <input type="hidden" name="dealId" value={deal.id} />
                      <input type="hidden" name="stageId" value={s.id} />
                      <button type="submit" className={cn(style, "hover:border-slate-400")} aria-label={`Move to ${s.name}`}>{inner}</button>
                    </form>
                  ) : (
                    <span className={style}>{inner}</span>
                  )}
                </li>
              );
            })}
          </ol>

          {stage.kind === "won" && (
            <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900">
              <Trophy className="size-5" aria-hidden /> Won {deal.closed_at ? formatWhen(new Date(deal.closed_at), tz, now, false) : ""}
            </p>
          )}
          {stage.kind === "lost" && (
            <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
              <p><span className="font-semibold text-slate-900">Lost:</span> {deal.loss?.label ?? "No reason given"}{deal.closed_at ? ` · ${formatWhen(new Date(deal.closed_at), tz, now, false)}` : ""}</p>
              {deal.lost_reason && <p className="mt-1 whitespace-pre-line text-slate-700">{deal.lost_reason}</p>}
            </div>
          )}

          {editable && stage.kind === "open" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {won && (
                <form action={moveDealForm} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <input type="hidden" name="dealId" value={deal.id} />
                  <input type="hidden" name="stageId" value={won.id} />
                  <p className="mb-3 text-sm text-emerald-900">
                    {deal.company ? `${deal.company.name} and its contacts` : "The contact"} will become Customers.
                  </p>
                  <SubmitButton className="w-full bg-emerald-700 hover:bg-emerald-800"><Trophy className="size-4" aria-hidden /> Mark as won</SubmitButton>
                </form>
              )}
              {lost && (
                <details className="rounded-xl border border-slate-200">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">Mark as lost…</summary>
                  <form action={moveDealForm} className="space-y-4 border-t border-slate-200 p-4">
                    <input type="hidden" name="dealId" value={deal.id} />
                    <input type="hidden" name="stageId" value={lost.id} />
                    <div className="space-y-1.5">
                      <label htmlFor="lossReasonId" className="block text-sm font-semibold text-slate-700">Why was it lost?</label>
                      <select id="lossReasonId" name="lossReasonId" required defaultValue="" className={selectClass}>
                        <option value="" disabled>Pick a reason</option>
                        {lossReasons.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="lostNotes" className="block text-sm font-semibold text-slate-700">Notes <span className="font-normal text-slate-500">(optional)</span></label>
                      <textarea id="lostNotes" name="lostNotes" rows={3} className={`${inputClass} py-3`} />
                    </div>
                    <SubmitButton variant="danger">Mark as lost</SubmitButton>
                  </form>
                </details>
              )}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* F-034 / F-037: value, close date and how sure we are of it. */}
        <div id="forecast" className="scroll-mt-24">
          <Card title="Forecast">
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-slate-500">Value</dt>
                <dd className="text-2xl font-bold text-slate-900">{formatUsd(Number(deal.value))}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-slate-500">Weighted ({stage.probability}%)</dt>
                <dd className="text-2xl font-bold text-slate-900">{formatUsd(weightedValue(Number(deal.value), stage.probability))}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-sm font-medium text-slate-500">Expected close</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2" data-testid="expected-close">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <CalendarClock className="size-4" aria-hidden /> {deal.expected_close_date ? dateLabel(deal.expected_close_date) : "Not set"}
                  </span>
                  <ConfidenceBadge confidence={deal.close_confidence} />
                  {flag && <DealFlag flag={flag} />}
                  {stage.kind === "open" && deal.going_cold && <DealFlag flag="cold" />}
                </dd>
                <dd className="mt-1 text-sm text-slate-500">
                  {CONFIDENCE_HINT[deal.close_confidence]}.
                  {deal.close_date_pushes > 0 && ` Pushed back ${deal.close_date_pushes === 1 ? "once" : `${deal.close_date_pushes} times`}.`}
                </dd>
              </div>
            </dl>
            {editable && stage.kind === "open" && (
              <form action={updateForecast} className="mt-5 space-y-4 border-t border-slate-100 pt-5" data-testid="forecast-form">
                <input type="hidden" name="dealId" value={deal.id} />
                <div className="space-y-1.5">
                  <label htmlFor="expectedClose" className="block text-sm font-semibold text-slate-700">Expected close date</label>
                  <input id="expectedClose" name="expectedClose" type="date" defaultValue={deal.expected_close_date ?? ""} className={inputClass} />
                </div>
                <ConfidencePicker value={deal.close_confidence} />
                <SubmitButton variant="secondary">Update forecast</SubmitButton>
              </form>
            )}
          </Card>
        </div>

        <Card title="Details">
          <dl className="space-y-4">
            <div>
              <dt className="text-sm font-medium text-slate-500">Company</dt>
              <dd>{deal.company ? <Link href={`/companies/view?id=${deal.company.id}`} className="inline-flex min-h-11 items-center gap-2 font-semibold underline"><Building2 className="size-4" aria-hidden />{deal.company.name}</Link> : "—"}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Main contact</dt>
              <dd>{deal.contact ? <Link href={`/contacts/view?id=${deal.contact.id}`} className="inline-flex min-h-11 items-center gap-2 font-semibold underline"><User className="size-4" aria-hidden />{contactName}</Link> : "—"}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Sales Contact</dt>
              <dd>{personLabel(deal.owner)}</dd>
            </div>
            {deal.notes && (
              <div>
                <dt className="text-sm font-medium text-slate-500">Notes</dt>
                <dd className="whitespace-pre-line">{deal.notes}</dd>
              </div>
            )}
          </dl>
        </Card>
      </div>

      {/* F-035: this stage's sales steps. */}
      {(steps.length > 0 || earlier.length > 0) && (
        <div id="steps" className="scroll-mt-24">
          <Card title={stage.kind === "open" ? `Sales steps · ${stage.name}` : "Sales steps"} action={steps.length > 0 && <span className="text-sm font-semibold text-slate-600" data-testid="step-progress">{progress.done} of {progress.total} done</span>}>
            {steps.length > 0 && (
              <ul className="divide-y divide-slate-100" aria-label={`${stage.name} steps`}>
                {steps.map((s) => {
                  const t = tickedById.get(s.id);
                  const task = taskByStep.get(s.id);
                  return (
                    <li key={s.id} className="flex items-start gap-3 py-3" data-testid="sales-step">
                      {editable ? (
                        <form action={toggleStep}>
                          <input type="hidden" name="dealId" value={deal.id} />
                          <input type="hidden" name="stepId" value={s.id} />
                          <input type="hidden" name="done" value={t ? "0" : "1"} />
                          <button
                            type="submit"
                            aria-label={t ? `Untick "${s.label}"` : `Tick "${s.label}"`}
                            aria-pressed={!!t}
                            className={cn(
                              "flex size-11 shrink-0 items-center justify-center rounded-lg border-2",
                              t ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-transparent hover:border-emerald-600 hover:text-emerald-600",
                            )}
                          >
                            <Check className="size-5" aria-hidden />
                          </button>
                        </form>
                      ) : (
                        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg border-2", t ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200")}>
                          {t && <Check className="size-5" aria-hidden />}
                        </span>
                      )}
                      <div className="min-w-0 flex-1 pt-1.5">
                        <p className={cn("font-semibold", t ? "text-slate-500" : "text-slate-900")}>{s.label}</p>
                        {t ? (
                          <p className="text-sm text-slate-500">{personLabel(t.completed_by)} · {formatWhen(new Date(t.completed_at), tz, now, false)}</p>
                        ) : task ? (
                          <p className={cn("text-sm", task.due_at && new Date(task.due_at) < now ? "font-medium text-red-700" : "text-slate-500")}>
                            Due {task.due_at ? formatWhen(new Date(task.due_at), tz, now) : "sometime"} · in Tasks
                          </p>
                        ) : (
                          editable && (
                            <details className="mt-1">
                              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-slate-600 underline [&::-webkit-details-marker]:hidden">
                                Set a due date
                              </summary>
                              <div className="mt-2 rounded-xl bg-slate-50 p-4">
                                <TaskForm dealId={deal.id} salesStepId={s.id} returnTo={returnTo} defaultTitle={s.label} submitLabel="Add to tasks" />
                              </div>
                            </details>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {earlier.length > 0 && (
              <details className="mt-3 border-t border-slate-100 pt-2">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-slate-600">Done in other stages ({earlier.length})</summary>
                <ul className="space-y-1 pt-1 text-slate-600">
                  {earlier.map((t) => (
                    <li key={t.step_id} className="flex items-center gap-2">
                      <Check className="size-4 text-emerald-600" aria-hidden /> {t.label} <span className="text-sm text-slate-500">· {personLabel(t.completed_by)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        </div>
      )}

      {await TrackingSection({ user: user, dealId: deal.id, returnTo: returnTo, name: contactName ?? deal.company?.name ?? deal.name, editable: editable, log: log, next: next })}
    </div>
  );
}

export default clientPage(DealPage, "Deal");
