// F-032, F-033, F-034: pipeline maths and stage rules shared by the board and the forms.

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
