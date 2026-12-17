import { describe, expect, test } from "vitest";
import { canOpenDeal, daysAgo, leadSchema, similarCompanies, splitName, statusChangeSchema } from "./leads";

const ID = "00000000-0000-0000-0000-0000000000a1";

describe("adding a lead", () => {
  test("[F-010] a lead needs a first name and an email or phone", () => {
    expect(leadSchema.safeParse({ firstName: "Jo" }).success).toBe(false);
    expect(leadSchema.safeParse({ firstName: "", email: "jo@x.com" }).success).toBe(false);
    expect(leadSchema.safeParse({ firstName: "Jo", email: "jo@x.com" }).success).toBe(true);
    expect(leadSchema.safeParse({ firstName: "Jo", phone: "+1 (555) 010-2000" }).success).toBe(true);
  });
  test("[F-010] email and phone are validated", () => {
    expect(leadSchema.safeParse({ firstName: "Jo", email: "not-an-email" }).success).toBe(false);
    expect(leadSchema.safeParse({ firstName: "Jo", phone: "call me" }).success).toBe(false);
  });
  test("[F-010] pick an existing company or type a new one, not both", () => {
    expect(leadSchema.safeParse({ firstName: "Jo", email: "jo@x.com", companyId: ID, newCompanyName: "Acme" }).success).toBe(false);
    expect(leadSchema.safeParse({ firstName: "Jo", email: "jo@x.com", newCompanyName: "Acme" }).success).toBe(true);
    expect(leadSchema.parse({ firstName: "Jo", email: "jo@x.com", companyId: "", sourceId: "" })).toEqual({ firstName: "Jo", email: "jo@x.com" });
  });
});

describe("lead status", () => {
  test("[F-011] unqualified needs a reason", () => {
    expect(statusChangeSchema.safeParse({ status: "unqualified" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ status: "unqualified", reasonId: ID }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ status: "contacted" }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ status: "converted" }).success).toBe(false);
  });
  test("[F-012] a deal can be opened only once a lead is qualified", () => {
    expect(canOpenDeal("qualified")).toBe(true);
    for (const s of ["new", "contacted", "unqualified", null]) expect(canOpenDeal(s)).toBe(false);
  });
});

describe("lead list helpers", () => {
  const now = new Date(2026, 11, 17, 10);
  test("[F-014] how long ago a lead was added", () => {
    expect(daysAgo(new Date(2026, 11, 17, 8), now)).toBe("today");
    expect(daysAgo(new Date(2026, 11, 16, 23), now)).toBe("yesterday");
    expect(daysAgo(new Date(2026, 11, 11), now)).toBe("6 days ago");
    expect(daysAgo(new Date(2026, 9, 17), now)).toBe("2 months ago");
  });
  test("[F-012] similar company names are spotted to avoid duplicates", () => {
    const companies = [{ name: "Acme Logistics" }, { name: "Bluebird Clinics" }, { name: "Summit Outdoor Co" }];
    expect(similarCompanies("acme logistics inc.", companies).map((c) => c.name)).toEqual(["Acme Logistics"]);
    expect(similarCompanies("Summit Outdoor", companies).map((c) => c.name)).toEqual(["Summit Outdoor Co"]);
    expect(similarCompanies("Northwind", companies)).toEqual([]);
    expect(similarCompanies("Co", companies)).toEqual([]);
  });
  test("[F-012] names split into first and last like the database does", () => {
    expect(splitName("  Mary  Ann Lee ")).toEqual({ firstName: "Mary", lastName: "Ann Lee" });
  });
});
