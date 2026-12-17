"use client";

import { useEffect } from "react";

/**
 * Tells the server the user's time zone, so dates and "today" are theirs (F-040, F-051).
 * It's on the sign-in page too, so the cookie is in place before the first screen.
 */
export function TimeZoneSync({ current }: { current?: string }) {
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz !== current) {
      document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    }
  }, [current]);
  return null;
}
