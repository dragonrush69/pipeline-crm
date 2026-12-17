// F-020, F-021, F-023, F-070, F-071: validation and helpers shared by the company,
// contact and options screens. The database enforces the same rules (S-20).
import { z } from "zod";

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());
// z.guid() accepts any well-formed id (the database decides if it exists); z.uuid() rejects non-RFC ids like the seed data uses.
const optionalUuid = z.preprocess((v) => (v === "" ? undefined : v), z.guid().optional());

/** Adds https:// to a bare domain so "acme.com" works. */
export function normalizeWebsite(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export const companySchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Company name is required").max(200),
  website: optionalText(200)
    .transform(normalizeWebsite)
    .refine((v) => !v || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v), "Enter a valid website, e.g. acme.com"),
  industry: optionalText(100),
  sizeId: optionalUuid,
  address: optionalText(500),
  notes: optionalText(5000),
  ownerId: optionalUuid,
});
export type CompanyInput = z.infer<typeof companySchema>;

export const contactSchema = z.object({
  id: optionalUuid,
  firstName: z.string().trim().min(1, "First name is required").max(100),
  lastName: optionalText(100),
  jobTitle: optionalText(150),
  email: z.preprocess((v) => (v === "" ? undefined : v), z.email("Enter a valid email address").optional()),
  phone: optionalText(20).refine((v) => !v || /^[0-9+()\-.\s]{7,20}$/.test(v), "Enter a valid phone number"),
  companyId: optionalUuid,
  sourceId: optionalUuid,
  ownerId: optionalUuid,
  notes: optionalText(5000),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const optionLabelSchema = z.string().trim().min(1, "Enter a name for the option").max(80, "Keep it under 80 characters");

export const salesPersonSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(120),
  email: z.email("Enter their Google email address"),
  role: z.enum(["rep", "manager"]),
  teamId: optionalUuid,
});

/** Turns a submitted form into a plain object, keeping only named fields. */
export function formValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.map((f) => [f, String(formData.get(f) ?? "")]));
}

/** First error message per field, for showing under inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Makes a search box safe to use in a database filter (no filter syntax, no wildcards). */
export function searchTerm(q: string | undefined): string {
  return (q ?? "").replace(/[,()%*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export function personName(p: { first_name?: string | null; last_name?: string | null } | null | undefined): string {
  if (!p) return "";
  return [p.first_name, p.last_name].filter(Boolean).join(" ");
}

/** Plain-English messages for errors the database raises. */
export function friendlyError(message: string | undefined, code?: string): string {
  const m = message ?? "";
  if (/primary customer must be linked/i.test(m)) return "The primary contact must be one of this company's contacts.";
  if (/pick a company size/i.test(m)) return "That company size is no longer available. Pick another.";
  if (/can't link customers/i.test(m)) return "You can't link contacts to that company.";
  if (/pick a (lead source|unqualified reason|loss reason)/i.test(m)) return "That choice is no longer available. Pick another.";
  if (/only admins can change prospect/i.test(m)) return "Only admins can change Prospect or Customer.";
  if (/contacts_lead_contact_method/i.test(m)) return "A lead needs an email or a phone number.";
  if (/contacts_unqualified_reason/i.test(m)) return "Pick a reason the lead is unqualified.";
  if (/only a qualified lead/i.test(m)) return "Only a qualified lead can become a deal.";
  if (/pick or add a company for this deal/i.test(m)) return "Pick a company for this deal.";
  if (/contact must belong to its company/i.test(m)) return "The contact must work at the deal's company.";
  if (/can't use that (contact|company)|is not available/i.test(m)) return "You can't use that record.";
  if (/loss reason is required/i.test(m)) return "Pick why the deal was lost.";
  if (/sales steps belong to open stages/i.test(m)) return "Sales steps can only go on open stages.";
  if (code === "23505") return "That already exists.";
  if (code === "23503") return "It's in use, so it can't be removed. Retire it instead.";
  if (code === "42501" || /row-level security/i.test(m)) return "You don't have permission to do that.";
  return "Something went wrong. Please try again.";
}
