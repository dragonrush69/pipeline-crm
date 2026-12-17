// F-010, F-011, F-012: lead validation. Mirrors the database rules so users get
// friendly messages before saving; the database remains the final authority (S-20).
import { z } from "zod";

export const LEAD_SOURCES = ["web", "referral", "event", "outbound", "other"] as const;
export const LEAD_STATUSES = ["new", "contacted", "qualified", "unqualified"] as const;

const phone = z.string().trim().regex(/^[0-9+()\-.\s]{7,20}$/, "Enter a valid phone number");

export const leadSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(200),
    companyName: z.string().trim().max(200).optional(),
    email: z.email("Enter a valid email address").optional(),
    phone: phone.optional(),
    source: z.enum(LEAD_SOURCES).default("other"),
    status: z.enum(LEAD_STATUSES).default("new"),
    unqualifiedReason: z.string().trim().max(500).optional(),
    notes: z.string().max(5000).optional(),
  })
  .refine((l) => l.email || l.phone, { message: "Add an email or a phone number", path: ["email"] })
  .refine((l) => l.status !== "unqualified" || !!l.unqualifiedReason, {
    message: "Say why this lead is unqualified",
    path: ["unqualifiedReason"],
  });

export type LeadInput = z.infer<typeof leadSchema>;

/** F-012: how a lead's name is split into a contact's first and last name (matches convert_lead). */
export function splitName(full: string): { firstName: string; lastName: string } {
  const trimmed = full.trim().replace(/\s+/g, " ");
  const [firstName, ...rest] = trimmed.split(" ");
  return { firstName: firstName ?? "", lastName: rest.join(" ") };
}

/** F-012: only qualified leads can be converted. */
export function canConvert(status: string): boolean {
  return status === "qualified";
}
