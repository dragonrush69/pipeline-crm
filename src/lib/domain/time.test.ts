import { describe, expect, test } from "vitest";
import { addWorkingDays, daysAgoIn, formatWhen, localDate, localDateTime, startOfTomorrow, validTimeZone, zonedToUtc } from "./time";

const NY = "America/New_York";
const LA = "America/Los_Angeles";

describe("time zones", () => {
  test("[F-040] a wall-clock time becomes the right instant, across daylight saving", () => {
    expect(zonedToUtc("2026-12-17T14:30", NY).toISOString()).toBe("2026-12-17T19:30:00.000Z"); // EST
    expect(zonedToUtc("2026-07-01T14:30", NY).toISOString()).toBe("2026-07-01T18:30:00.000Z"); // EDT
    expect(zonedToUtc("2026-12-17T14:30", LA).toISOString()).toBe("2026-12-17T22:30:00.000Z");
  });
  test("[F-040] instants show in the user's zone, not the server's", () => {
    const t = new Date("2026-12-18T03:00:00Z"); // 10pm on the 17th in New York
    expect(localDate(t, NY)).toBe("2026-12-17");
    expect(localDateTime(t, NY)).toBe("2026-12-17T22:00");
    expect(localDate(t, "UTC")).toBe("2026-12-18");
  });
  test("[F-051] tomorrow starts at local midnight", () => {
    expect(startOfTomorrow(new Date("2026-12-17T15:00:00Z"), NY).toISOString()).toBe("2026-12-18T05:00:00.000Z");
  });
  test("[F-040] [F-050] dates read naturally", () => {
    const now = new Date("2026-12-17T15:00:00Z"); // Thu 10am NY
    expect(formatWhen(new Date("2026-12-17T19:30:00Z"), NY, now)).toBe("Today · 2:30 PM");
    expect(formatWhen(new Date("2026-12-18T14:00:00Z"), NY, now)).toBe("Tomorrow · 9:00 AM");
    expect(formatWhen(new Date("2026-12-16T14:00:00Z"), NY, now)).toBe("Yesterday · 9:00 AM");
    expect(formatWhen(new Date("2026-12-21T14:00:00Z"), NY, now)).toBe("Mon, Dec 21 · 9:00 AM");
    expect(formatWhen(new Date("2027-01-05T14:00:00Z"), NY, now, false)).toBe("Tue, Jan 5, 2027");
    expect(daysAgoIn(new Date("2026-12-14T15:00:00Z"), NY, now)).toBe("3 days ago");
  });
  test("[F-043] working days skip the weekend", () => {
    expect(addWorkingDays("2026-12-17", 2)).toBe("2026-12-21"); // Thu + 2 → Mon
    expect(addWorkingDays("2026-12-18", 1)).toBe("2026-12-21"); // Fri + 1 → Mon
  });
  test("[F-040] an unknown time zone falls back to US Eastern", () => {
    expect(validTimeZone("Not/AZone")).toBe(NY);
    expect(validTimeZone(undefined)).toBe(NY);
    expect(validTimeZone(LA)).toBe(LA);
  });
});
