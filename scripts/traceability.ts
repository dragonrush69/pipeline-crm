/**
 * Feature ↔ test traceability report.
 *   npx tsx scripts/traceability.ts
 * Reads FEATURES.md, docs/SECURITY.md, every test file, and any results in test-results/
 * (unit.json from Vitest, e2e.json from Playwright, db.tap from `supabase test db`).
 * Writes test-results/traceability.md (and the GitHub job summary in CI).
 * Fails if a test is tagged with an unknown ID, a "Done" feature has no tests, or any test failed.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildReport, findTests, parseFeatures, parseSecurity, type Failure, type Layer, type TestCase } from "./traceability-lib";

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

function walk(dir: string, match: RegExp): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : walk(full, match);
    return match.test(name) ? [full] : [];
  });
}

const features = parseFeatures(read("FEATURES.md"));
const security = parseSecurity(read("docs/SECURITY.md"));
const requirements = [...features, ...security];

const sources: [string, Layer, RegExp][] = [
  ["src", "unit", /\.test\.tsx?$/],
  ["scripts", "unit", /\.test\.ts$/],
  ["supabase/tests", "database", /\.sql$/],
  ["e2e", "e2e", /\.spec\.ts$/],
];
const tests: TestCase[] = sources.flatMap(([dir, layer, re]) =>
  walk(path.join(root, dir), re).flatMap((f) => findTests(readFileSync(f, "utf8"), layer, path.relative(root, f))),
);

// ---- results ---------------------------------------------------------------
const failures: Failure[] = [];
const results = path.join(root, "test-results");
const ran: Record<Layer, boolean> = { unit: false, database: false, e2e: false };

if (existsSync(path.join(results, "unit.json"))) {
  ran.unit = true;
  const json = JSON.parse(readFileSync(path.join(results, "unit.json"), "utf8"));
  for (const file of json.testResults ?? [])
    for (const a of file.assertionResults ?? [])
      if (a.status === "failed") failures.push({ title: a.title, layer: "unit" });
}

if (existsSync(path.join(results, "e2e.json"))) {
  ran.e2e = true;
  const json = JSON.parse(readFileSync(path.join(results, "e2e.json"), "utf8"));
  const visit = (suite: { specs?: unknown[]; suites?: unknown[] }) => {
    for (const spec of (suite.specs ?? []) as { title: string; tests: { projectName: string; status: string }[] }[])
      for (const t of spec.tests)
        if (t.status === "unexpected") failures.push({ title: spec.title, layer: "e2e", detail: t.projectName });
    for (const s of (suite.suites ?? []) as never[]) visit(s);
  };
  for (const s of json.suites ?? []) visit(s);
}

if (existsSync(path.join(results, "db.tap"))) {
  ran.database = true;
  for (const m of readFileSync(path.join(results, "db.tap"), "utf8").matchAll(/Failed test \d+: "(.*)"/g))
    failures.push({ title: m[1], layer: "database" });
}

const report = buildReport(requirements, tests, failures);

// ---- output -----------------------------------------------------------------
const layers = (ts: TestCase[]) =>
  (["unit", "database", "e2e"] as Layer[]).map((l) => `${ts.filter((t) => t.layer === l).length || "·"}`).join(" | ");

const lines: string[] = ["# Feature traceability", ""];
lines.push(
  `Tests found: **${tests.length}** (unit ${tests.filter((t) => t.layer === "unit").length}, database ${tests.filter((t) => t.layer === "database").length}, end-to-end ${tests.filter((t) => t.layer === "e2e").length}). ` +
    `Results read: ${(Object.keys(ran) as Layer[]).filter((l) => ran[l]).join(", ") || "none"}.`,
  "",
);

if (report.impacted.size > 0) {
  lines.push("## ⚠️ Features affected by failing tests", "", "| Requirement | Failing tests |", "|---|---|");
  for (const [id, fs] of [...report.impacted].sort()) {
    const r = requirements.find((x) => x.id === id);
    lines.push(`| **${id}** ${r?.title ?? ""} | ${fs.map((f) => `${f.layer}${f.detail ? ` (${f.detail})` : ""}: ${f.title}`).join("<br>")} |`);
  }
  lines.push("");
} else if (Object.values(ran).some(Boolean)) {
  lines.push("✅ No failing tests.", "");
}

lines.push("## Coverage by requirement", "", "| ID | Requirement | Status | Unit | Database | E2E | Result |", "|---|---|---|---|---|---|---|");
for (const r of requirements) {
  const ts = report.coverage.get(r.id)!;
  const result = report.impacted.has(r.id) ? "❌ failing" : ts.length === 0 ? "— no tests" : "✅";
  lines.push(`| ${r.id} | ${r.title} | ${r.status ?? "control"} | ${layers(ts)} | ${result} |`);
}

const problems: string[] = [];
if (report.unknownTags.length) problems.push(`Tests tagged with IDs that aren't in FEATURES.md or SECURITY.md: ${report.unknownTags.join(", ")}`);
if (report.doneWithoutTests.length) problems.push(`Features marked Done with no tests: ${report.doneWithoutTests.join(", ")}`);
if (failures.length) problems.push(`${failures.length} failing test(s) — see "Features affected" above.`);
if (problems.length) lines.splice(2, 0, "## ❌ Problems", "", ...problems.map((p) => `- ${p}`), "");

const markdown = lines.join("\n") + "\n";
mkdirSync(results, { recursive: true });
writeFileSync(path.join(results, "traceability.md"), markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);

const untested = requirements.filter((r) => report.coverage.get(r.id)!.length === 0).length;
console.log(`Traceability: ${requirements.length} requirements, ${requirements.length - untested} with tests, ${untested} without.`);
for (const [id, fs] of report.impacted) console.log(`  IMPACTED ${id}: ${fs.map((f) => f.title).join(" | ")}`);
for (const p of problems) console.error(`  PROBLEM: ${p}`);
console.log("Report: test-results/traceability.md");
process.exit(problems.length ? 1 : 0);
