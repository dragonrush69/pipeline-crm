import { validTimeZone } from "@/lib/domain/time";

/** The user's own time zone, straight from their browser (F-040, F-051). */
export async function getTimeZone(): Promise<string> {
  return validTimeZone(typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "");
}
