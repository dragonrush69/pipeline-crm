"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Plus, Snowflake } from "lucide-react";
import { PageHeader } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { buttonClass, selectClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { UUID, canEdit, getOptions, getSalesPeople } from "@/lib/data";
import { DEAL_SELECT, getStages, getSteps, getTicked, type DealRow } from "@/lib/deals";
import { getTimeZone } from "@/lib/time-zone";
import { CLOSE_WINDOWS, CLOSE_WINDOW_LABEL, closeWindowRange, formatUsd, openPipelineWeighted, type CloseWindow } from "@/lib/domain/pipeline";
import { localDate } from "@/lib/domain/time";
import { personLabel } from "@/lib/tracking";
import { cn } from "@/lib/utils";
import { Board, type BoardDeal } from "./board";

type Params = { owner?: string; close?: string; cold?: string };

/** F-032 / F-034 / F-037 / F-044: the pipeline board with totals and filters. */
async function DealsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = (await getCurrentUser())!;
  const params = await searchParams;
  const owner = params.owner && UUID.test(params.owner) ? params.owner : "";
  const close: CloseWindow = (CLOSE_WINDOWS as readonly string[]).includes(params.close ?? "") ? (params.close as CloseWindow) : "all";
  const cold = params.cold === "1";
  const tz = await getTimeZone();
  const today = localDate(new Date(), tz);
  const supabase = await createClient();

  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  let query = supabase
    .from("deals")
    .select(DEAL_SELECT)
    .is("deleted_at", null)
    .or(`closed_at.is.null,closed_at.gte.${since}`)
    .order("expected_close_date", { ascending: true, nullsFirst: false })
    .limit(1000);
  if (owner) query = query.eq("owner_id", owner);

  const [{ data }, stages, steps, lossReasons, salesPeople] = await Promise.all([
    query,
    getStages(supabase),
    getSteps(supabase),
    user.role === "viewer" ? Promise.resolve([]) : getOptions(supabase, "loss_reason"),
    user.role === "rep" ? Promise.resolve([]) : getSalesPeople(supabase, user),
  ]);
  const kindOf = new Map(stages.map((s) => [s.id, s.kind]));
  const all = (data ?? []) as unknown as DealRow[];
  const openDeals = all.filter((d) => kindOf.get(d.stage_id) === "open");
  const range = closeWindowRange(close, today);
  const inWindow = (d: DealRow) =>
    close === "all" || (!!d.expected_close_date && (!range.from || d.expected_close_date >= range.from) && (!range.to || d.expected_close_date <= range.to));
  const coldCount = openDeals.filter((d) => d.going_cold && inWindow(d)).length;
  // Close-date and cold filters are about open deals; recently closed ones stay in their columns.
  const shown = all.filter((d) => kindOf.get(d.stage_id) !== "open" || (inWindow(d) && (!cold || d.going_cold)));
  const shownOpen = shown.filter((d) => kindOf.get(d.stage_id) === "open");

  const ticked = await getTicked(supabase, shownOpen.map((d) => d.id));
  const stepStage = new Map(steps.map((s) => [s.id, s.stage_id]));
  const doneCount = (d: DealRow) => ticked.filter((t) => t.deal_id === d.id && stepStage.get(t.step_id) === d.stage_id).length;

  const deals: BoardDeal[] = shown.map((d) => ({
    id: d.id,
    name: d.name,
    value: Number(d.value),
    stageId: d.stage_id,
    companyName: d.company?.name ?? null,
    expectedClose: d.expected_close_date,
    confidence: d.close_confidence,
    pushes: d.close_date_pushes,
    goingCold: d.going_cold,
    stepsDone: doneCount(d),
    nextStep: d.next_task?.title ?? null,
    ownerName: d.owner ? personLabel(d.owner) : null,
    editable: canEdit(user, d),
  }));
  const total = shownOpen.reduce((sum, d) => sum + Number(d.value), 0);
  const weighted = openPipelineWeighted(stages, shownOpen.map((d) => ({ id: d.id, value: Number(d.value), stageId: d.stage_id })));
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(owner && { owner }), ...(close !== "all" && { close }), ...(cold && { cold: "1" }), ...extra });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    return `/deals${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deals"
        subtitle={
          <span data-testid="pipeline-totals">
            {shownOpen.length} open · {formatUsd(total)} · <span className="font-semibold text-slate-700">{formatUsd(weighted)} weighted</span>
          </span>
        }
        action={user.role !== "viewer" && <ButtonLink href="/deals/new"><Plus className="size-5" aria-hidden /> New deal</ButtonLink>}
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Close date" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {CLOSE_WINDOWS.map((w) => (
            <Link
              key={w}
              href={qs({ close: w === "all" ? "" : w })}
              aria-current={w === close ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 font-semibold",
                w === close ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
              )}
            >
              {CLOSE_WINDOW_LABEL[w]}
            </Link>
          ))}
          <Link
            href={qs({ cold: cold ? "" : "1" })}
            aria-current={cold ? "true" : undefined}
            data-testid="deal-cold-filter"
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold",
              cold ? "border-sky-700 bg-sky-700 text-white" : "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100",
            )}
          >
            <Snowflake className="size-4" aria-hidden /> {cold ? "Showing going cold only" : `Going cold (${coldCount})`}
          </Link>
        </nav>

        {salesPeople.length > 0 && (
          <form className="flex gap-2">
            {close !== "all" && <input type="hidden" name="close" value={close} />}
            {cold && <input type="hidden" name="cold" value="1" />}
            <label htmlFor="owner" className="sr-only">Sales Contact</label>
            <select id="owner" name="owner" defaultValue={owner} className={cn(selectClass, "min-w-52")}>
              <option value="">Everyone</option>
              {salesPeople.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>
              ))}
            </select>
            <button type="submit" className={buttonClass("secondary")}>Filter</button>
          </form>
        )}
      </div>

      <Board
        stages={stages.map((s) => ({ ...s, stepCount: steps.filter((st) => st.stage_id === s.id).length }))}
        deals={deals}
        lossReasons={lossReasons}
        today={today}
        showOwner={user.role !== "rep" && !owner}
      />
    </div>
  );
}

export default clientPage(DealsPage, "Deals");
