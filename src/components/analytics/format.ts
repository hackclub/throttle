import { formatDuration } from "@/lib/format";
import { formatHours } from "@/lib/tiers";

// How analytics pages write numbers. A dash means there's nothing to work it out from.

export const NONE = "–";

export const whole = (n: number): string => Math.round(n).toLocaleString("en-US");

export const decimal = (n: number | null, places = 1): string =>
  n === null ? NONE : n.toLocaleString("en-US", { maximumFractionDigits: places });

/** 0.423 -> "42%". Small shares keep a decimal, so they don't read as 0%. */
export function percent(share: number | null): string {
  if (share === null) return NONE;
  const n = 100 * share;
  return `${n > 0 && n < 10 ? Math.round(n * 10) / 10 : Math.round(n)}%`;
}

export const hours = (n: number | null): string => (n === null ? NONE : formatHours(n));

/** Milliseconds -> "2d 4h". */
export const span = (ms: number | null): string => (ms === null ? NONE : formatDuration(ms / 1000));

/** 3 -> "+3", and 0 -> "no change". */
export function change(n: number, format: (n: number) => string = whole): string {
  return n === 0 ? "no change" : `${n > 0 ? "+" : "−"}${format(Math.abs(n))}`;
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${whole(n)} ${n === 1 ? one : many}`;
