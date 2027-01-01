import { RESOLUTION_ENDS } from "@/lib/streaks";

// Days are "YYYY-MM-DD" with no time zone, so they're always formatted in UTC.
function dayFormat(options: Intl.DateTimeFormatOptions) {
  const fmt = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  return (day: string) => fmt.format(Date.parse(`${day}T00:00:00Z`));
}

export const shortDay = dayFormat({ month: "short", day: "numeric" });
export const weekday = dayFormat({ weekday: "short" });

/** "Feb 28" */
export const ENDS_LABEL = shortDay(RESOLUTION_ENDS);
export const ENDS_YEAR = RESOLUTION_ENDS.slice(0, 4);

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
