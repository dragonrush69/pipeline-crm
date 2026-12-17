// Dates and times in the user's own time zone (F-040, F-050, F-051).
// The server may run in UTC; the browser tells us the user's zone in a cookie.

export const DEFAULT_TZ = "America/New_York";

export function validTimeZone(tz: string | undefined | null): string {
  if (!tz) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

interface Parts { year: number; month: number; day: number; hour: number; minute: number }

function parts(date: Date, tz: string): Parts {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-17" in the given zone. */
export function localDate(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** "2026-12-17T14:30", for <input type="datetime-local">. */
export function localDateTime(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${localDate(date, tz)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** The instant a wall-clock time ("2026-12-17T14:30") happens in the given zone. Handles daylight saving. */
export function zonedToUtc(local: string, tz: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error(`Bad local time: ${local}`);
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const offsetAt = (t: number) => {
    const p = parts(new Date(t), tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t); // second pass settles daylight-saving edges
  return new Date(t);
}

/** Adds calendar days to "YYYY-MM-DD". */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Adds working days (Monday–Friday) to "YYYY-MM-DD". */
export function addWorkingDays(day: string, n: number): string {
  let d = day;
  let left = n;
  while (left > 0) {
    d = addDays(d, 1);
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}

/** Start of tomorrow in the user's zone, as an instant. */
export function startOfTomorrow(now: Date, tz: string): Date {
  return zonedToUtc(`${addDays(localDate(now, tz), 1)}T00:00`, tz);
}

/** "Today · 2:30 PM", "Tomorrow · 9:00 AM", "Yesterday · …", "Mon, Dec 21 · …", with the year if it differs. */
export function formatWhen(date: Date, tz: string, now: Date = new Date(), withTime = true): string {
  const day = localDate(date, tz);
  const today = localDate(now, tz);
  const time = date.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  let label: string;
  if (day === today) label = "Today";
  else if (day === addDays(today, 1)) label = "Tomorrow";
  else if (day === addDays(today, -1)) label = "Yesterday";
  else
    label = date.toLocaleDateString("en-US", {
      timeZone: tz, weekday: "short", month: "short", day: "numeric",
      ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}),
    });
  return withTime ? `${label} · ${time}` : label;
}

/** "3 days ago" in the user's zone. */
export function daysAgoIn(date: Date, tz: string, now: Date = new Date()): string {
  const days = Math.round((Date.parse(localDate(now, tz)) - Date.parse(localDate(date, tz))) / 864e5);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months === 1 ? "a month ago" : `${months} months ago`;
}
