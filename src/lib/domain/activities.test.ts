import { describe, expect, test } from "vitest";
import { activitySchema, dueLocal, safeReturnTo, suggestNextStep, taskSchema } from "./activities";

describe("logging an activity", () => {
  const base = { type: "call", subject: "Intro call", occurredAt: "2026-12-17T10:30" };
  test("[F-040] an activity needs a subject and a date and time", () => {
    expect(activitySchema.safeParse(base).success).toBe(true);
    expect(activitySchema.safeParse({ ...base, subject: " " }).success).toBe(false);
    expect(activitySchema.safeParse({ ...base, occurredAt: "yesterday" }).success).toBe(false);
    expect(activitySchema.safeParse({ ...base, type: "fax" }).success).toBe(false);
  });
  test("[F-040] only calls and meetings have a duration", () => {
    expect(activitySchema.parse({ ...base, duration: "20" }).duration).toBe(20);
    expect(activitySchema.safeParse({ ...base, type: "note", duration: "5" }).success).toBe(false);
    expect(activitySchema.safeParse({ ...base, duration: "2000" }).success).toBe(false);
    expect(activitySchema.parse({ ...base, type: "note", duration: "" }).duration).toBeUndefined();
  });
});

describe("tasks and next steps", () => {
  test("[F-050] a task needs a title; priority defaults to normal", () => {
    expect(taskSchema.safeParse({ title: "" }).success).toBe(false);
    expect(taskSchema.parse({ title: "Send pricing", priority: "" }).priority).toBe("normal");
    expect(taskSchema.safeParse({ title: "x", priority: "urgent" }).success).toBe(false);
  });
  test("[F-050] a due date without a time means 9am", () => {
    expect(dueLocal({ dueDate: "2026-12-18" })).toBe("2026-12-18T09:00");
    expect(dueLocal({ dueDate: "2026-12-18", dueTime: "15:30" })).toBe("2026-12-18T15:30");
    expect(dueLocal({})).toBeNull();
  });
  test("[F-043] the next step is suggested from what just happened", () => {
    expect(suggestNextStep("call", "Sofia", "2026-12-17")).toEqual({ title: "Follow up with Sofia", dueDate: "2026-12-21" });
    expect(suggestNextStep("email", "Sofia", "2026-12-17").title).toBe("Check for a reply from Sofia");
    expect(suggestNextStep("meeting", "Ben", "2026-12-18")).toEqual({ title: "Send Ben a recap", dueDate: "2026-12-21" });
    expect(suggestNextStep("lead", "", "2026-12-17").title).toBe("First contact with them");
  });
  test("[F-040] forms only send people back to our own pages", () => {
    expect(safeReturnTo("/contacts/view?id=60000000-0000-0000-0000-000000000002")).toBe("/contacts/view?id=60000000-0000-0000-0000-000000000002");
    expect(safeReturnTo("/tasks")).toBe("/tasks");
    expect(safeReturnTo("/deals/view?id=70000000-0000-0000-0000-000000000002")).toBe("/deals/view?id=70000000-0000-0000-0000-000000000002");
    expect(safeReturnTo("https://evil.example")).toBeNull();
    expect(safeReturnTo("//evil.example/contacts/x")).toBeNull();
    expect(safeReturnTo("/contacts/view?id=60000000-0000-0000-0000-000000000002&next=https://evil.example")).toBeNull();
  });
});

test("[F-012] [F-043] a new deal suggests booking a discovery meeting", () => {
  expect(suggestNextStep("deal", "Ben", "2026-12-17")).toEqual({ title: "Book a discovery meeting with Ben", dueDate: "2026-12-21" });
});
