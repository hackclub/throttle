// Formats stored timestamps. Never reads the clock, so it's safe during render.
// Pinned to UTC so server and client agree.
const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Nov 20, 2026 */
export function formatDate(date: Date): string {
  return dateFmt.format(date);
}

const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/** Nov 20, 2026, 14:05 (UTC) */
export function formatDateTime(date: Date): string {
  return dateTimeFmt.format(date);
}

/** "just now", "5 minutes ago", "3 days ago", and the date once it's over a month old. */
export function timeAgo(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (minutes < 60) return ago(minutes, "minute");
  if (minutes < 60 * 24) return ago(Math.floor(minutes / 60), "hour");
  if (minutes < 60 * 24 * 30) return ago(Math.floor(minutes / (60 * 24)), "day");
  return formatDate(date);
}

/** Nov 20, 2026 at 14:05 UTC */
export function formatTimestamp(date: Date): string {
  const time = date.toISOString().slice(11, 16);
  return `${formatDate(date)} at ${time} UTC`;
}

/**
 * Elapsed seconds (computed by the caller, e.g. in SQL) -> "2d 4h", "3h 5m", "35m".
 * Under a minute reads "0m".
 */
export function formatDuration(seconds: number): string {
  const mins = Math.max(0, Math.floor(seconds / 60));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${m}m`;
  return `${m}m`;
}
