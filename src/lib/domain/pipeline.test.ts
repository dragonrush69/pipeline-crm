import { describe, expect, test } from "vitest";
import {
  checkStageMove, closeFlag, closeWindowRange, dealSchema, formatUsd, openPipelineWeighted, stageMoveSchema, stageTotals,
  stepProgress, suggestDealName, untickedSteps, weightedValue, type Stage,
} from "./pipeline";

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

describe("deal form", () => {
  const base = { name: "Acme fleet", value: "$48,000", companyId: "", contactId: "", expectedClose: "", confidence: "", ownerId: "", notes: "" };
  test("[F-031] dollar signs and commas are fine; blank value means $0", () => {
    expect(dealSchema.parse(base).value).toBe(48000);
    expect(dealSchema.parse({ ...base, value: "" }).value).toBe(0);
  });
  test("[F-031] a deal needs a name and can't be negative", () => {
    expect(dealSchema.safeParse({ ...base, name: " " }).success).toBe(false);
    expect(dealSchema.safeParse({ ...base, value: "-5" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...base, value: "lots" }).success).toBe(false);
  });
  test("[F-037] confidence defaults to Medium and must be High, Medium or Low", () => {
    expect(dealSchema.parse(base).confidence).toBe("medium");
    expect(dealSchema.safeParse({ ...base, confidence: "certain" }).success).toBe(false);
  });
  test("[F-033] losing a deal needs a reason", () => {
    const id = "00000000-0000-0000-0000-000000000001";
    expect(stageMoveSchema.safeParse({ stageId: id, kind: "lost" }).success).toBe(false);
    expect(stageMoveSchema.safeParse({ stageId: id, kind: "lost", lossReasonId: id }).success).toBe(true);
    expect(stageMoveSchema.safeParse({ stageId: id, kind: "won" }).success).toBe(true);
  });
  test("[F-012] a deal opened from a lead is named after its company", () => {
    expect(suggestDealName("Bluebird Clinics", "Ben Ortiz")).toBe("Bluebird Clinics – new deal");
    expect(suggestDealName(null, "Ben Ortiz")).toBe("Ben Ortiz – new deal");
  });
});

describe("close date confidence", () => {
  const today = "2026-12-17";
  test("[F-037] an open deal past its close date is overdue", () => {
    expect(closeFlag({ expectedClose: "2026-12-16", pushes: 0, kind: "open" }, today)).toBe("overdue");
    expect(closeFlag({ expectedClose: "2026-12-17", pushes: 0, kind: "open" }, today)).toBe(null);
  });
  test("[F-037] a date pushed back twice is slipping", () => {
    expect(closeFlag({ expectedClose: "2027-02-01", pushes: 1, kind: "open" }, today)).toBe(null);
    expect(closeFlag({ expectedClose: "2027-02-01", pushes: 2, kind: "open" }, today)).toBe("slipping");
  });
  test("[F-037] closed deals are never flagged", () => {
    expect(closeFlag({ expectedClose: "2026-01-01", pushes: 5, kind: "won" }, today)).toBe(null);
  });
  test("[F-032] close date filter windows", () => {
    expect(closeWindowRange("30", today)).toEqual({ from: "2026-12-17", to: "2027-01-16" });
    expect(closeWindowRange("overdue", today)).toEqual({ to: "2026-12-16" });
    expect(closeWindowRange("all", today)).toEqual({});
  });
});

describe("sales steps", () => {
  const steps = [
    { id: "c", label: "Proposal reviewed", position: 3 },
    { id: "a", label: "Proposal drafted", position: 1 },
    { id: "b", label: "Proposal sent", position: 2 },
  ];
  test("[F-035] progress counts only this stage's ticked steps", () => {
    expect(stepProgress(steps, ["a", "zzz"])).toEqual({ done: 1, total: 3 });
  });
  test("[F-035] unticked steps are listed in order when a deal moves on", () => {
    expect(untickedSteps(steps, ["b"])).toEqual(["Proposal drafted", "Proposal reviewed"]);
  });
});
