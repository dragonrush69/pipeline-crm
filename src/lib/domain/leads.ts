// F-010, F-011, F-012, F-014: leads are Prospect contacts at a lead stage (D-024).
// These rules mirror the database so users get clear messages before saving (S-20).
import { z } from "zod";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  unqualified: "Unqualified",
};

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const optionalId = z.preprocess(blank, z.guid().optional());

export const leadSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: optionalText(100),
    jobTitle: optionalText(150),
    email: z.preprocess(blank, z.email("Enter a valid email address").optional()),
    phone: optionalText(20).refine((v) => !v || /^[0-9+()\-.\s]{7,20}$/.test(v), "Enter a valid phone number"),
    companyId: optionalId,
    newCompanyName: optionalText(200),
    sourceId: optionalId,
    ownerId: optionalId,
    notes: optionalText(5000),
  })
  .refine((l) => l.email || l.phone, { message: "Add an email or a phone number", path: ["email"] })
  .refine((l) => !(l.companyId && l.newCompanyName), {
    message: "Pick an existing company or type a new one, not both",
    path: ["newCompanyName"],
  });
export type LeadInput = z.infer<typeof leadSchema>;

export const statusChangeSchema = z
  .object({
    status: z.enum(LEAD_STATUSES),
    reasonId: optionalId,
    notes: optionalText(2000),
  })
  .refine((s) => s.status !== "unqualified" || !!s.reasonId, {
    message: "Pick a reason",
    path: ["reasonId"],
  });

/** F-012: a deal can be opened once a lead is qualified. */
export function canOpenDeal(status: string | null | undefined): boolean {
  return status === "qualified";
}

/** F-014: "today", "yesterday", "3 days ago". */
export function daysAgo(date: Date | string, now: Date = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 864e5);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months === 1 ? "a month ago" : `${months} months ago`;
}

/** F-012 / F-020: does a typed company name look like one we already have? */
export function similarCompanies<T extends { name: string }>(name: string, companies: T[]): T[] {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\b(inc|llc|ltd|limited|co|corp|corporation|company|the)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const n = norm(name);
  if (!n) return [];
  return companies.filter((c) => {
    const m = norm(c.name);
    return m === n || (n.length >= 4 && (m.startsWith(n) || n.startsWith(m)) && m.length >= 4);
  });
}

/** Kept for the legacy `convert_lead` database function until it's retired (D-024). */
export function splitName(full: string): { firstName: string; lastName: string } {
  const [firstName, ...rest] = full.trim().replace(/\s+/g, " ").split(" ");
  return { firstName: firstName ?? "", lastName: rest.join(" ") };
}
