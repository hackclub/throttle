// The rules for streaks and resolutions. Everything that counts days or works out
// a bonus goes through here. No database, so the browser can use it too.

/** Journaled in one day for it to count. */
export const DAY_MINUTES = 60;
/** A day ends at 3am, so a late night still counts for the day it started on. */
export const DAY_ENDS_HOUR = 3;
/** The freeze only saves streaks this long, so it isn't spent on a one-day streak. */
export const FREEZE_FROM = 3;
/** The last day that counts for a resolution. Move it if Throttle gets extended. */
export const RESOLUTION_ENDS = "2027-02-28";
export const RESOLUTION_MIN_DAYS = 10;
export const RESOLUTION_NOTE_MAX = 80;
/** Extra fuel, in percent, for keeping a resolution. */
export const RESOLUTION_PERCENT = 10;
/**
 * Extra fuel, in percent, for the best streak while working on an aircraft.
 * Only the highest one counts. With the resolution that's at most 15%. Ask before
 * raising either, since it has to fit in the budget.
 */
export const STREAK_BONUSES = [
  { days: 3, percent: 2 },
  { days: 7, percent: 3 },
  { days: 14, percent: 5 },
] as const;
/** The most both can add together. */
export const MAX_BONUS_PERCENT = RESOLUTION_PERCENT + Math.max(...STREAK_BONUSES.map((b) => b.percent));

/** Days are "YYYY-MM-DD" in the maker's own time zone. */
export type DayMinutes = { day: string; minutes: number };

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b: 0 on the same day. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** The time zone if it's a real one, otherwise null. It comes from the browser. */
export function validTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

function partsIn(at: Date, timeZone: string | null): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** Which day a moment counts for. Before 3am it's still the day before. */
export function streakDay(at: Date, timeZone: string | null): string {
  const p = partsIn(at, timeZone);
  const day = `${p.year}-${p.month}-${p.day}`;
  return Number(p.hour) < DAY_ENDS_HOUR ? addDays(day, -1) : day;
}

/** The hour on the maker's clock, 0 to 23. */
export function localHour(at: Date, timeZone: string | null): number {
  return Number(partsIn(at, timeZone).hour);
}

export type Streak = {
  /** Days in a row up to now. Today only adds to it once it counts. */
  current: number;
  longest: number;
  todayMinutes: number;
  todayDone: boolean;
  /** The missed day the freeze covered, or null while they still have it. */
  frozenDay: string | null;
  /** How long the streak was at the end of each day that counted. */
  lengths: Map<string, number>;
};

/**
 * Works a streak out from everything someone has journaled. Everyone has one
 * freeze. It covers a single missed day, keeps the streak going without adding to
 * it, and isn't spent on a gap it can't save. Nothing is stored, so deleting an
 * entry puts everything right by itself.
 */
export function streakFrom(logged: DayMinutes[], today: string): Streak {
  const minutes = new Map<string, number>();
  for (const { day, minutes: m } of logged) minutes.set(day, (minutes.get(day) ?? 0) + m);
  const days = [...minutes]
    .filter(([day, m]) => m >= DAY_MINUTES && day <= today)
    .map(([day]) => day)
    .sort();

  const lengths = new Map<string, number>();
  let run = 0;
  let longest = 0;
  let last: string | null = null;
  let frozenDay: string | null = null;
  /** Whether a run that ended on `last` is still going on `day`. Spends the freeze if that's what it takes. */
  const reaches = (day: string): boolean => {
    if (!last) return false;
    const gap = daysBetween(last, day) - 1;
    if (gap <= 0) return true;
    if (gap > 1 || frozenDay || run < FREEZE_FROM) return false;
    frozenDay = addDays(last, 1);
    return true;
  };
  for (const day of days) {
    run = reaches(day) ? run + 1 : 1;
    longest = Math.max(longest, run);
    lengths.set(day, run);
    last = day;
  }

  return {
    current: reaches(today) ? run : 0,
    longest,
    todayMinutes: minutes.get(today) ?? 0,
    todayDone: last === today,
    frozenDay,
    lengths,
  };
}

/** The longest a streak got between two days, both included. */
export function bestStreakBetween(streak: Streak, from: string, to: string): number {
  let best = 0;
  for (const [day, length] of streak.lengths) if (day >= from && day <= to) best = Math.max(best, length);
  return best;
}

export function streakPercent(days: number): number {
  return STREAK_BONUSES.findLast((b) => days >= b.days)?.percent ?? 0;
}

export function nextStreakBonus(days: number): (typeof STREAK_BONUSES)[number] | null {
  return STREAK_BONUSES.find((b) => b.days > days) ?? null;
}

export function bonusFuel(fuel: number, percent: number): number {
  return Math.round((fuel * percent) / 100);
}

/** How many days counted from the day the resolution was made until it ends. */
export function resolutionDays(streak: Streak, startsOn: string): number {
  let n = 0;
  for (const day of streak.lengths.keys()) if (day >= startsOn && day <= RESOLUTION_ENDS) n++;
  return n;
}

/** Days left to journal on, today included. 0 once it's over. */
export function resolutionDaysLeft(today: string): number {
  return Math.max(0, daysBetween(today, RESOLUTION_ENDS) + 1);
}

/** The highest goal that can still be reached: the days already done, plus every day left. */
export function resolutionMaxGoal(streak: Streak, startsOn: string, today: string): number {
  const countedToday = streak.todayDone && today >= startsOn && today <= RESOLUTION_ENDS ? 1 : 0;
  return resolutionDays(streak, startsOn) - countedToday + resolutionDaysLeft(today);
}
