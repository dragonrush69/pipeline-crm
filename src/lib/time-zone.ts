import { cookies } from "next/headers";
import { validTimeZone } from "@/lib/domain/time";

/** The signed-in user's time zone, from the cookie their browser sets (TimeZoneSync). */
export async function getTimeZone(): Promise<string> {
  return validTimeZone(decodeURIComponent((await cookies()).get("tz")?.value ?? ""));
}
