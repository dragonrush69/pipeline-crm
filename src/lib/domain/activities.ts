// F-040 / F-043 / F-050: logging activities, suggesting the next step, adding tasks.
import { z } from "zod";
import { addWorkingDays } from "./time";

export const ACTIVITY_TYPES = ["call", "email", "meeting", "note"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const ACTIVITY_LABEL: Record<ActivityType, string> = { call: "Call", email: "Email", meeting: "Meeting", note: "Note" };
export const hasDuration = (t: ActivityType) => t === "call" || t === "meeting";

export const PRIORITIES = ["low", "normal", "high"] as const;
export const PRIORITY_LABEL = { low: "Low", normal: "Normal", high: "High" } as const;

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a date and time");

export const activitySchema = z
  .object({
    type: z.enum(ACTIVITY_TYPES),
    subject: z.string().trim().min(1, "Add a subject").max(200),
    details: optionalText(5000),
    outcome: optionalText(200),
    occurredAt: localDateTime,
    duration: z.preprocess(blank, z.coerce.number().int("Whole minutes only").min(0).max(1440, "At most 24 hours").optional()),
  })
  .refine((a) => a.duration === undefined || hasDuration(a.type), { message: "Only calls and meetings have a duration", path: ["duration"] });
export type ActivityInput = z.infer<typeof activitySchema>;

export const taskSchema = z.object({
  title: z.string().trim().min(1, "Add what needs doing").max(200),
  dueDate: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date").optional()),
  dueTime: z.preprocess(blank, z.string().regex(/^\d{2}:\d{2}$/, "Enter a time").optional()),
  priority: z.preprocess(blank, z.enum(PRIORITIES).default("normal")),
  assigneeId: z.preprocess(blank, z.guid().optional()),
});
export type TaskInput = z.infer<typeof taskSchema>;

/** The local due time to store: the chosen time, or 9am if only a date was given. */
export function dueLocal(t: Pick<TaskInput, "dueDate" | "dueTime">): string | null {
  if (!t.dueDate) return null;
  return `${t.dueDate}T${t.dueTime ?? "09:00"}`;
}

/** F-043: a sensible next step after each kind of activity, due in working days. */
export function suggestNextStep(after: ActivityType | "lead" | "deal", firstName: string, today: string): { title: string; dueDate: string } {
  const who = firstName.trim() || "them";
  const plan: Record<ActivityType | "lead" | "deal", [string, number]> = {
    lead: [`First contact with ${who}`, 1],
    deal: [`Book a discovery meeting with ${who}`, 2],
    call: [`Follow up with ${who}`, 2],
    email: [`Check for a reply from ${who}`, 3],
    meeting: [`Send ${who} a recap`, 1],
    note: [`Follow up with ${who}`, 5],
  };
  const [title, days] = plan[after];
  return { title, dueDate: addWorkingDays(today, days) };
}

/** Where a tracking form may send the user back to (only our own record pages). */
export function safeReturnTo(path: string | null | undefined): string | null {
  if (!path) return null;
  return /^\/(contacts|companies|deals)\/view\?id=[0-9a-f-]{36}$|^\/(tasks|activities)$/i.test(path) ? path : null;
}
