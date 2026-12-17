import { describe, expect, test } from "vitest";
import { checkStageMove, formatUsd, openPipelineWeighted, stageTotals, weightedValue, type Stage } from "./pipeline";

const stages: Stage[] = [
  { id: "won", name: "Closed Won", position: 5, probability: 100, kind: "won" },
  { id: "q", name: "Qualification", position: 1, probability: 10, kind: "open" },
  { id: "p", name: "Proposal", position: 3, probability: 50, kind: "open" },
  { id: "lost", name: "Closed Lost", position: 6, probability: 0, kind: "lost" },
];

describe("weighted pipeline value", () => {
  test("[F-034] weighted value is value × stage probability", () => {
    expect(weightedValue(48000, 50)).toBe(24000);
    expect(weightedValue(999.99, 25)).toBe(250);
  });

  test("[F-034] [F-031] negative values and impossible probabilities are rejected", () => {
    expect(() => weightedValue(-1, 50)).toThrow(RangeError);
    expect(() => weightedValue(100, 101)).toThrow(RangeError);
  });

  test("[F-034] open pipeline total ignores won and lost deals", () => {
    const deals = [
      { id: "1", value: 10000, stageId: "q" },
      { id: "2", value: 20000, stageId: "p" },
      { id: "3", value: 50000, stageId: "won" },
      { id: "4", value: 70000, stageId: "lost" },
    ];
    expect(openPipelineWeighted(stages, deals)).toBe(1000 + 10000);
  });
});

describe("pipeline board columns", () => {
  test("[F-032] columns come back in stage order with count and total value", () => {
    const totals = stageTotals(stages, [
      { id: "1", value: 100, stageId: "p" },
      { id: "2", value: 300, stageId: "p" },
    ]);
    expect(totals.map((t) => t.stageId)).toEqual(["q", "p", "won", "lost"]);
    expect(totals[1]).toEqual({ stageId: "p", count: 2, total: 400, weighted: 200 });
    expect(totals[0]).toEqual({ stageId: "q", count: 0, total: 0, weighted: 0 });
  });
});

describe("stage moves", () => {
  const lost = stages.find((s) => s.kind === "lost")!;
  test("[F-033] moving to Closed Lost needs a loss reason", () => {
    expect(checkStageMove(lost)).toEqual({ ok: false, needs: "lostReason" });
    expect(checkStageMove(lost, "   ")).toEqual({ ok: false, needs: "lostReason" });
    expect(checkStageMove(lost, "Price")).toEqual({ ok: true });
  });
  test("[F-032] moving between open stages needs nothing extra", () => {
    expect(checkStageMove(stages[2])).toEqual({ ok: true });
  });
});

test("[F-032] values display as whole US dollars", () => {
  expect(formatUsd(48000)).toBe("$48,000");
});
