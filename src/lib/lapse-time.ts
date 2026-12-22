import type { LogEntry } from "@/lib/db/schema";

// Shared by the journal form and the server, so both add up time the same way.

/** A Lapse as shown on a journal entry or in the picker. */
export type LapseInfo = {
  id: string;
  name: string;
  /** Real time recorded, not the length of the video. */
  seconds: number;
  thumbnailUrl: string | null;
  recordedAt: Date;
};

export type EntryWithLapses = LogEntry & { lapses: LapseInfo[] };

/** "off" means Throttle has no Lapse app set up. */
export type LapseStatus = "off" | "disconnected" | "connected";

export const MAX_LAPSES = 20;

/** Whole minutes covered by these Lapses. An entry's minutes include them. */
export function lapseMinutes(lapses: Pick<LapseInfo, "seconds">[]): number {
  return Math.floor(lapses.reduce((sum, l) => sum + l.seconds, 0) / 60);
}

/** Anyone with the link can open it, even if the Lapse is unlisted. */
export function lapseUrl(id: string): string {
  return `https://lapse.hackclub.com/timelapse/${encodeURIComponent(id)}`;
}
