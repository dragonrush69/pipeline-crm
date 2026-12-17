// D-008 / D-012: links features (F-xxx) and security controls (S-xx) to the tests that cover them,
// and failing tests back to the features they affect.

export const TAG = /\[((?:F-\d{3})|(?:S-\d{2}))\]/g;

export type Layer = "unit" | "database" | "e2e";

export interface Requirement {
  id: string;
  title: string;
  phase?: number;
  status?: string;
}

export interface TestCase {
  title: string;
  layer: Layer;
  file: string;
}

export function tagsOf(title: string): string[] {
  return [...title.matchAll(TAG)].map((m) => m[1]);
}

/** Reads "### F-010 Create and edit leads · Phase 1 · Planned" headings from FEATURES.md. */
export function parseFeatures(markdown: string): Requirement[] {
  const out: Requirement[] = [];
  for (const line of markdown.split("\n")) {
    const m = line.match(/^###\s+(F-\d{3})\s+(.+?)\s+·\s+Phase\s+(\d+)\s+·\s+(\w[\w ]*)\s*$/);
    if (m) out.push({ id: m[1], title: m[2], phase: Number(m[3]), status: m[4].trim() });
  }
  return out;
}

/** Reads "| S-01 | Control … |" rows from docs/SECURITY.md. */
export function parseSecurity(markdown: string): Requirement[] {
  const out: Requirement[] = [];
  for (const line of markdown.split("\n")) {
    const m = line.match(/^\|\s*(S-\d{2})\s*\|\s*(.+?)\s*\|/);
    if (m) out.push({ id: m[1], title: m[2].replace(/\*\*/g, "").slice(0, 90) });
  }
  return out;
}

/** Finds tagged test titles in TypeScript test files and pgTAP files. */
export function findTests(source: string, layer: Layer, file: string): TestCase[] {
  const titles =
    layer === "database"
      ? [...source.matchAll(/'((?:\[(?:F|S)-\d+\]\s*)+[^']*(?:''[^']*)*)'/g)].map((m) => m[1].replace(/''/g, "'"))
      : [...source.matchAll(/\btest\(\s*(["'`])((?:\[(?:F|S)-\d+\]\s*)+.*?)\1/g)].map((m) => m[2]);
  return titles.map((title) => ({ title, layer, file }));
}

export interface Failure {
  title: string;
  layer: Layer;
  detail?: string;
}

export interface Report {
  coverage: Map<string, TestCase[]>;
  impacted: Map<string, Failure[]>;
  unknownTags: string[];
  doneWithoutTests: string[];
}

export function buildReport(requirements: Requirement[], tests: TestCase[], failures: Failure[]): Report {
  const known = new Set(requirements.map((r) => r.id));
  const coverage = new Map<string, TestCase[]>(requirements.map((r) => [r.id, []]));
  const unknown = new Set<string>();
  for (const t of tests) {
    for (const id of tagsOf(t.title)) {
      if (known.has(id)) coverage.get(id)!.push(t);
      else unknown.add(id);
    }
  }
  const impacted = new Map<string, Failure[]>();
  for (const f of failures) {
    for (const id of tagsOf(f.title)) impacted.set(id, [...(impacted.get(id) ?? []), f]);
  }
  const doneWithoutTests = requirements
    .filter((r) => r.status === "Done" && coverage.get(r.id)!.length === 0)
    .map((r) => r.id);
  return { coverage, impacted, unknownTags: [...unknown].sort(), doneWithoutTests };
}
