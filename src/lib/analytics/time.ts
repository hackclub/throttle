import { DAY_MS } from "./math";

// Time ranges for the charts. Days and weeks are UTC, and weeks start on Monday.

export const RANGES = [
  { key: "14d", label: "14 days" },
  { key: "30d", label: "30 days" },
  { key: "12w", label: "12 weeks" },
  { key: "26w", label: "26 weeks" },
  { key: "months", label: "Months" },
  { key: "all", label: "All" },
] as const;

export type RangeKey = (typeof RANGES)[number]["key"];

export function parseRange(value: string | undefined): RangeKey {
  return RANGES.find((r) => r.key === value)?.key ?? "30d";
}

export type Bucket = {
  /** Included. */
  start: number;
  /** Not included. */
  end: number;
  /** "Jan 2", or "Jan 2027" for a month. */
  label: string;
};

export function startOfDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** Monday 00:00 UTC. */
export function startOfWeek(ms: number): number {
  const day = startOfDay(ms);
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;
}

export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

const dayLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export const shortDay = (ms: number): string => dayLabel.format(ms);

function stepped(start: number, now: number, days: number): Bucket[] {
  const buckets: Bucket[] = [];
  for (let at = start; at <= now; at += days * DAY_MS) {
    buckets.push({ start: at, end: at + days * DAY_MS, label: shortDay(at) });
  }
  return buckets;
}

/** Oldest first, ending with the one holding `now`. Leaves out everything before `first`, when there was no data yet. */
export function bucketsFor(range: RangeKey, now: number, first: number): Bucket[] {
  const from = Math.min(first, now);
  const day = startOfDay(now);
  const week = startOfWeek(now);
  switch (range) {
    case "14d":
      return stepped(Math.max(day - 13 * DAY_MS, startOfDay(from)), now, 1);
    case "30d":
      return stepped(Math.max(day - 29 * DAY_MS, startOfDay(from)), now, 1);
    case "12w":
      return stepped(Math.max(week - 11 * 7 * DAY_MS, startOfWeek(from)), now, 7);
    case "26w":
      return stepped(Math.max(week - 25 * 7 * DAY_MS, startOfWeek(from)), now, 7);
    case "all":
      return stepped(startOfWeek(from), now, 7);
    case "months": {
      const buckets: Bucket[] = [];
      const d = new Date(from);
      for (let m = 0; ; m++) {
        const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1);
        if (start > now) return buckets;
        buckets.push({
          start,
          end: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m + 1, 1),
          label: monthLabel.format(start),
        });
      }
    }
  }
}

export const within = (at: number, { start, end }: { start: number; end: number }): boolean => at >= start && at < end;
