import { describe, expect, test } from "vitest";
import { companySchema, contactSchema, fieldErrors, friendlyError, normalizeWebsite, optionLabelSchema, personName, salesPersonSchema, searchTerm } from "./records";

describe("company form", () => {
  test("[F-020] a company needs a name; empty optional fields are dropped", () => {
    expect(companySchema.safeParse({ name: "  " }).success).toBe(false);
    const r = companySchema.parse({ name: " Acme ", industry: "", sizeId: "", address: "" });
    expect(r).toEqual({ name: "Acme" });
  });
  test("[F-020] websites without https:// are accepted and normalised", () => {
    expect(normalizeWebsite("acme.com")).toBe("https://acme.com");
    expect(companySchema.parse({ name: "A", website: "acme.com" }).website).toBe("https://acme.com");
    expect(companySchema.safeParse({ name: "A", website: "not a site" }).success).toBe(false);
  });
  test("[F-020] [F-070] size and Sales Contact must be real ids", () => {
    expect(companySchema.safeParse({ name: "A", sizeId: "big" }).success).toBe(false);
    expect(companySchema.safeParse({ name: "A", ownerId: "00000000-0000-4000-8000-000000000000" }).success).toBe(true);
    // ids that aren't strict RFC 4122 (as in the seed data) still work
    expect(companySchema.safeParse({ name: "A", sizeId: "00000000-0000-0000-0000-0000000000a1" }).success).toBe(true);
  });
});

describe("contact form", () => {
  test("[F-021] a contact needs a first name; email and phone are validated", () => {
    expect(contactSchema.safeParse({ firstName: "" }).success).toBe(false);
    expect(contactSchema.safeParse({ firstName: "Pat", email: "nope" }).success).toBe(false);
    expect(contactSchema.safeParse({ firstName: "Pat", phone: "call me" }).success).toBe(false);
    expect(contactSchema.safeParse({ firstName: "Pat", email: "pat@x.com", phone: "+1 510 555 0100" }).success).toBe(true);
  });
  test("[F-021] errors are reported per field", () => {
    const r = contactSchema.safeParse({ firstName: "", email: "x" });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["email", "firstName"]);
  });
  test("[F-021] names display as first and last name", () => {
    expect(personName({ first_name: "Pat", last_name: "Lee" })).toBe("Pat Lee");
    expect(personName({ first_name: "Cher", last_name: "" })).toBe("Cher");
    expect(personName(null)).toBe("");
  });
});

describe("options and sales people", () => {
  test("[F-070] option names are required and short", () => {
    expect(optionLabelSchema.safeParse(" ").success).toBe(false);
    expect(optionLabelSchema.safeParse("x".repeat(81)).success).toBe(false);
    expect(optionLabelSchema.parse(" 5,000+ ")).toBe("5,000+");
  });
  test("[F-071] a sales person needs a name, an email and a sales role", () => {
    expect(salesPersonSchema.safeParse({ fullName: "Jamie", email: "jamie@x.com", role: "rep" }).success).toBe(true);
    expect(salesPersonSchema.safeParse({ fullName: "Jamie", email: "jamie@x.com", role: "admin" }).success).toBe(false);
    expect(salesPersonSchema.safeParse({ fullName: "", email: "bad", role: "rep" }).success).toBe(false);
  });
});

describe("safety", () => {
  test("[S-22] search text can't inject database filter syntax", () => {
    expect(searchTerm("acme,name.eq.x)")).toBe("acme name.eq.x");
    expect(searchTerm("  100%  ")).toBe("100");
    expect(searchTerm(undefined)).toBe("");
  });
  test("[F-023] [F-024] database errors become plain English", () => {
    expect(friendlyError("The primary customer must be linked to this company")).toMatch(/one of this company's contacts/);
    expect(friendlyError("You can't link customers to that company")).toMatch(/can't link/);
    expect(friendlyError("x", "23503")).toMatch(/Retire it/);
    expect(friendlyError("Only admins can change Prospect or Customer")).toMatch(/Only admins/);
    expect(friendlyError("Pick a lead source from the list")).toMatch(/no longer available/);
    expect(friendlyError("new row violates row-level security policy")).toMatch(/permission/);
  });
});
