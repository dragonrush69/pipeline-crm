import { describe, expect, test } from "vitest";
import { buildReport, findTests, parseFeatures, parseSecurity, tagsOf } from "./traceability-lib";

describe("traceability", () => {
  test("[F-064] reads feature IDs, phase and status from the feature log", () => {
    const md = "### F-010 Create and edit leads · Phase 1 · Planned\n### F-052 Home screen (\"Today\") · Phase 1 · Done\nnoise";
    expect(parseFeatures(md)).toEqual([
      { id: "F-010", title: "Create and edit leads", phase: 1, status: "Planned" },
      { id: "F-052", title: 'Home screen ("Today")', phase: 1, status: "Done" },
    ]);
    expect(parseSecurity("| S-03 | **RLS on** everywhere | check |")).toEqual([{ id: "S-03", title: "RLS on everywhere" }]);
  });

  test("[F-064] finds tagged tests in TypeScript and SQL", () => {
    expect(findTests(`test("[F-001] [F-052] signs in", () => {})`, "e2e", "a.ts")[0].title).toBe("[F-001] [F-052] signs in");
    expect(findTests(`select is(1, 1, '[F-012] the lead''s activities move');`, "database", "b.sql")[0].title).toBe(
      "[F-012] the lead's activities move",
    );
    expect(tagsOf("[F-001] [S-04] x")).toEqual(["F-001", "S-04"]);
  });

  test("[F-064] maps failures to the features they affect and flags gaps", () => {
    const reqs = [
      { id: "F-001", title: "Sign in", status: "Done" },
      { id: "F-002", title: "Invite", status: "Done" },
    ];
    const r = buildReport(
      reqs,
      [{ title: "[F-001] ok", layer: "unit", file: "x" }, { title: "[F-999] stray", layer: "unit", file: "x" }],
      [{ title: "[F-001] ok", layer: "unit" }],
    );
    expect([...r.impacted.keys()]).toEqual(["F-001"]);
    expect(r.doneWithoutTests).toEqual(["F-002"]);
    expect(r.unknownTags).toEqual(["F-999"]);
  });
});
