import { describe, expect, test } from "vitest";
import { groupTasks, taskGroup } from "./tasks";

const now = new Date(2026, 11, 17, 10, 0); // 17 Dec 2026, 10:00 local

describe("task groups", () => {
  test("[F-051] an open task due before now is overdue", () => {
    expect(taskGroup({ id: "a", status: "open", dueAt: new Date(2026, 11, 17, 9, 0) }, now)).toBe("overdue");
    expect(taskGroup({ id: "b", status: "open", dueAt: new Date(2026, 11, 16, 23, 0) }, now)).toBe("overdue");
  });
  test("[F-051] an open task due later today is today", () => {
    expect(taskGroup({ id: "c", status: "open", dueAt: new Date(2026, 11, 17, 23, 59) }, now)).toBe("today");
  });
  test("[F-051] tasks due from tomorrow, or with no date, are upcoming", () => {
    expect(taskGroup({ id: "d", status: "open", dueAt: new Date(2026, 11, 18, 0, 0) }, now)).toBe("upcoming");
    expect(taskGroup({ id: "e", status: "open", dueAt: null }, now)).toBe("upcoming");
  });
  test("[F-051] done tasks are done, even if they were overdue", () => {
    expect(taskGroup({ id: "f", status: "done", dueAt: new Date(2026, 0, 1) }, now)).toBe("done");
  });
  test("[F-051] [F-052] groups are sorted by due date, undated last", () => {
    const g = groupTasks(
      [
        { id: "late", status: "open" as const, dueAt: new Date(2026, 11, 20) },
        { id: "none", status: "open" as const, dueAt: null },
        { id: "soon", status: "open" as const, dueAt: new Date(2026, 11, 19) },
      ],
      now,
    );
    expect(g.upcoming.map((t) => t.id)).toEqual(["soon", "late", "none"]);
  });
});

describe("task groups in the user's time zone", () => {
  test("[F-051] today means today where the user is, not on the server", () => {
    const now = new Date("2026-12-17T15:00:00Z"); // 10am in New York
    const lateTonightNY = new Date("2026-12-18T03:00:00Z"); // 10pm NY, already the 18th in UTC
    expect(taskGroup({ id: "x", status: "open", dueAt: lateTonightNY }, now, "America/New_York")).toBe("today");
    expect(taskGroup({ id: "x", status: "open", dueAt: lateTonightNY }, now, "UTC")).toBe("upcoming");
  });
});

