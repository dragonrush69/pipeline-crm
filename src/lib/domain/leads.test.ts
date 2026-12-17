import { describe, expect, test } from "vitest";
import { canConvert, leadSchema, splitName } from "./leads";

describe("lead validation", () => {
  test("[F-010] a lead needs a name and an email or phone", () => {
    expect(leadSchema.safeParse({ name: "Jo" }).success).toBe(false);
    expect(leadSchema.safeParse({ name: "", email: "jo@x.com" }).success).toBe(false);
    expect(leadSchema.safeParse({ name: "Jo", email: "jo@x.com" }).success).toBe(true);
    expect(leadSchema.safeParse({ name: "Jo", phone: "+1 (555) 010-2000" }).success).toBe(true);
  });
  test("[F-010] email and phone are validated", () => {
    expect(leadSchema.safeParse({ name: "Jo", email: "not-an-email" }).success).toBe(false);
    expect(leadSchema.safeParse({ name: "Jo", phone: "call me" }).success).toBe(false);
  });
  test("[F-011] unqualified needs a reason", () => {
    expect(leadSchema.safeParse({ name: "Jo", email: "jo@x.com", status: "unqualified" }).success).toBe(false);
    expect(
      leadSchema.safeParse({ name: "Jo", email: "jo@x.com", status: "unqualified", unqualifiedReason: "No budget" }).success,
    ).toBe(true);
  });
  test("[F-010] source defaults to other and status to new", () => {
    const r = leadSchema.parse({ name: "Jo", email: "jo@x.com" });
    expect(r.source).toBe("other");
    expect(r.status).toBe("new");
  });
});

describe("lead conversion", () => {
  test("[F-012] only qualified leads can be converted", () => {
    expect(canConvert("qualified")).toBe(true);
    for (const s of ["new", "contacted", "unqualified", "converted"]) expect(canConvert(s)).toBe(false);
  });
  test("[F-012] the lead name splits into first and last name like the database does", () => {
    expect(splitName("Jordan Blake")).toEqual({ firstName: "Jordan", lastName: "Blake" });
    expect(splitName("  Mary  Ann Lee ")).toEqual({ firstName: "Mary", lastName: "Ann Lee" });
    expect(splitName("Cher")).toEqual({ firstName: "Cher", lastName: "" });
  });
});
