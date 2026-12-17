// F-031 – F-037: pipeline maths, deal forms and stage rules shared by the board and the forms.
import { z } from "zod";
import { addDays } from "./time";

export type StageKind = "open" | "won" | "lost";

export interface Stage {
  id: string;
  name: string;
  position: number;
  probability: number; // 0–100
  kind: StageKind;
}

export interface DealSummary {
  id: string;
  value: number;
  stageId: string;
}

/** F-034: deal value × stage win probability, rounded to cents. */
export function weightedValue(value: number, probability: number): number {
  if (value < 0) throw new RangeError("Deal value cannot be negative");
  if (probability < 0 || probability > 100) throw new RangeError("Probability must be 0–100");
  return Math.round(value * probability) / 100;
}

export interface StageTotals {
  stageId: string;
  count: number;
  total: number;
  weighted: number;
}

/** F-032 / F-034: per-column count, total and weighted total, in stage order. */
export function stageTotals(stages: Stage[], deals: DealSummary[]): StageTotals[] {
  return [...stages]
    .sort((a, b) => a.position - b.position)
    .map((stage) => {
      const inStage = deals.filter((d) => d.stageId === stage.id);
      const total = inStage.reduce((sum, d) => sum + d.value, 0);
      return {
        stageId: stage.id,
        count: inStage.length,
        total,
        weighted: inStage.reduce((sum, d) => sum + weightedValue(d.value, stage.probability), 0),
      };
    });
}

/** F-034: weighted value of the open pipeline (won and lost deals excluded). */
export function openPipelineWeighted(stages: Stage[], deals: DealSummary[]): number {
  const open = new Map(stages.filter((s) => s.kind === "open").map((s) => [s.id, s]));
  return deals.reduce((sum, d) => {
    const stage = open.get(d.stageId);
    return stage ? sum + weightedValue(d.value, stage.probability) : sum;
  }, 0);
}

export type MoveCheck = { ok: true } | { ok: false; needs: "lostReason" };

/** F-033: a move to a "lost" stage needs a loss reason (the database enforces this too). */
export function checkStageMove(target: Stage, lostReason?: string | null): MoveCheck {
  if (target.kind === "lost" && !lostReason?.trim()) return { ok: false, needs: "lostReason" };
  return { ok: true };
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

// -----------------------------------------------------------------------------
// F-031 / F-037: deal forms.
// -----------------------------------------------------------------------------

export const CONFIDENCE = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE)[number];
export const CONFIDENCE_LABEL: Record<Confidence, string> = { high: "High", medium: "Medium", low: "Low" };
export const CONFIDENCE_HINT: Record<Confidence, string> = {
  high: "Very likely to close by this date",
  medium: "Could close by this date",
  low: "Unlikely to close by this date",
};

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const day = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date").optional());
const money = z.preprocess(
  (v) => (typeof v === "string" ? (v.replace(/[$,\s]/g, "") === "" ? 0 : v.replace(/[$,\s]/g, "")) : v),
  z.coerce.number({ error: "Enter an amount in dollars" }).min(0, "The value can't be negative").max(1e12, "That's too large"),
);

export const dealSchema = z.object({
  name: z.string().trim().min(1, "Give the deal a name").max(200),
  value: money,
  companyId: z.preprocess(blank, z.guid().optional()),
  contactId: z.preprocess(blank, z.guid().optional()),
  expectedClose: day,
  confidence: z.preprocess(blank, z.enum(CONFIDENCE).default("medium")),
  ownerId: z.preprocess(blank, z.guid().optional()),
  notes: z.preprocess(blank, z.string().trim().max(5000).optional()),
});
export type DealInput = z.infer<typeof dealSchema>;

export const openDealSchema = dealSchema.pick({ name: true, value: true, companyId: true, expectedClose: true, ownerId: true });

export const stageMoveSchema = z
  .object({
    stageId: z.guid(),
    kind: z.enum(["open", "won", "lost"]),
    lossReasonId: z.preprocess(blank, z.guid().optional()),
    lostNotes: z.preprocess(blank, z.string().trim().max(2000).optional()),
  })
  .refine((m) => m.kind !== "lost" || m.lossReasonId, { message: "Pick why the deal was lost", path: ["lossReasonId"] });

/** F-012: a starting name for a deal opened from a lead. */
export function suggestDealName(companyName: string | null | undefined, contactName: string): string {
  return companyName?.trim() ? `${companyName.trim()} – new deal` : `${contactName.trim()} – new deal`;
}

// -----------------------------------------------------------------------------
// F-037: is the expected close date still believable?
// -----------------------------------------------------------------------------
export type CloseFlag = "overdue" | "slipping" | null;

/** Open deals past their date are overdue; a date pushed back twice or more is slipping. */
export function closeFlag(d: { expectedClose: string | null; pushes: number; kind: StageKind }, today: string): CloseFlag {
  if (d.kind !== "open") return null;
  if (d.expectedClose && d.expectedClose < today) return "overdue";
  if (d.pushes >= 2) return "slipping";
  return null;
}

/** F-032: board filter on expected close date. */
export const CLOSE_WINDOWS = ["all", "30", "90", "overdue"] as const;
export type CloseWindow = (typeof CLOSE_WINDOWS)[number];
export const CLOSE_WINDOW_LABEL: Record<CloseWindow, string> = {
  all: "Any close date",
  "30": "Closing in 30 days",
  "90": "Closing in 90 days",
  overdue: "Past close date",
};
export function closeWindowRange(w: CloseWindow, today: string): { from?: string; to?: string } {
  if (w === "30") return { from: today, to: addDays(today, 30) };
  if (w === "90") return { from: today, to: addDays(today, 90) };
  if (w === "overdue") return { to: addDays(today, -1) };
  return {};
}

// -----------------------------------------------------------------------------
// F-035: sales step progress.
// -----------------------------------------------------------------------------
export interface Step {
  id: string;
  label: string;
  position: number;
}

/** "2 of 3" for the steps of one stage; ticks for other stages don't count. */
export function stepProgress(steps: Step[], tickedIds: Iterable<string>): { done: number; total: number } {
  const ticked = new Set(tickedIds);
  return { done: steps.filter((s) => ticked.has(s.id)).length, total: steps.length };
}

/** Steps left unticked when a deal moves on, in order. */
export function untickedSteps(steps: Step[], tickedIds: Iterable<string>): string[] {
  const ticked = new Set(tickedIds);
  return [...steps].sort((a, b) => a.position - b.position).filter((s) => !ticked.has(s.id)).map((s) => s.label);
}
