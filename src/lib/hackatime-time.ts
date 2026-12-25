// Shared by the project page, the review and Airtable, so they all add up time the same way.

/** Time from a linked Hackatime project that counts for one review. */
export type HackatimeTime = {
  /** Hackatime's own number for the person, which reviewers have to pass on. */
  hackatimeId: number;
  name: string;
  /** The stretch of time it covers. The end isn't included. */
  startsAt: Date;
  endsAt: Date;
  /** Without synced Lapses, which are attached to journal entries instead. */
  seconds: number;
  /** The part of `seconds` that was AI coding. Only for reviewers. */
  aiSeconds: number;
};

/** What the maker sees of a linked project. */
export type HackatimeLink = { name: string; seconds: number; removable: boolean };

/** Whether this maker can link projects. "off" when the site has no Hackatime app. */
export type HackatimeStatus = "off" | "connected" | "disconnected";

export const MAX_HACKATIME_LINKS = 5;

export function hackatimeMinutes(times: Pick<HackatimeTime, "seconds">[]): number {
  return Math.floor(times.reduce((sum, t) => sum + t.seconds, 0) / 60);
}

export function aiMinutes(times: Pick<HackatimeTime, "aiSeconds">[]): number {
  return Math.floor(times.reduce((sum, t) => sum + t.aiSeconds, 0) / 60);
}
