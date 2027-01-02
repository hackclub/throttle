import { HOUR_MS, bands, groupBy, mean, median, percentile, ratio, type Band } from "./math";
import type { Scope } from "./filters";
import type { Entry } from "./types";

// How people journal.

export type JournalHabits = {
  entries: number;
  /** Projects with at least one entry. */
  projects: number;
  perProject: { average: number | null; median: number | null; p90: number | null };
  hours: { average: number | null; median: number | null; p90: number | null };
  /** Milliseconds between two entries on the same project. */
  gap: { average: number | null; median: number | null };
  words: { average: number | null; median: number | null };
  withLapse: number | null;
  photosEach: number | null;
};

export function gapsBetween(entries: Entry[]): number[] {
  return [...groupBy(entries, (e) => e.projectId).values()].flatMap((own) =>
    own.slice(1).map((e, i) => e.createdAt - own[i].createdAt),
  );
}

export function journalHabits(scope: Scope): JournalHabits {
  const { entries } = scope;
  const counts = [...scope.entriesOf.values()].map((own) => own.length);
  const hours = entries.map((e) => e.minutes / 60);
  const gaps = gapsBetween(entries);
  const words = entries.map((e) => e.words);
  return {
    entries: entries.length,
    projects: counts.length,
    perProject: { average: mean(counts), median: median(counts), p90: percentile(counts, 0.9) },
    hours: { average: mean(hours), median: median(hours), p90: percentile(hours, 0.9) },
    gap: { average: mean(gaps), median: median(gaps) },
    words: { average: mean(words), median: median(words) },
    withLapse: ratio(entries.filter((e) => e.lapses > 0).length, entries.length),
    photosEach: mean(entries.map((e) => e.photos)),
  };
}

export type Heatmap = {
  /** Entries by weekday (0 is Monday) and hour of the day, both in UTC. */
  cells: number[][];
  max: number;
  busiest: { weekday: number; hour: number } | null;
};

export function journalHeatmap(scope: Scope): Heatmap {
  const cells = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const e of scope.entries) {
    const at = new Date(e.createdAt);
    cells[(at.getUTCDay() + 6) % 7][at.getUTCHours()]++;
  }
  const max = Math.max(0, ...cells.flat());
  const weekday = cells.findIndex((row) => row.includes(max));
  return { cells, max, busiest: max > 0 ? { weekday, hour: cells[weekday].indexOf(max) } : null };
}

export function entryLengths(scope: Scope): Band[] {
  return bands(
    scope.entries.map((e) => e.minutes / 60),
    [
      { from: 0, label: "Under 1 h" },
      { from: 1, label: "1 to 2 h" },
      { from: 2, label: "2 to 4 h" },
      { from: 4, label: "4 to 8 h" },
      { from: 8, label: "8 h or more" },
    ],
  );
}

/** Drafts nobody has written anything for, by how long ago they were started. */
export function silentDrafts(scope: Scope): Band[] {
  const ages = scope.projects
    .filter((p) => p.status === "drafting" && (scope.minutes.get(p.id)?.total ?? 0) === 0)
    .map((p) => (scope.now - p.createdAt) / (24 * HOUR_MS));
  return bands(ages, [
    { from: 0, label: "Started today" },
    { from: 1, label: "1 to 3 days ago" },
    { from: 3, label: "3 to 7 days ago" },
    { from: 7, label: "1 to 2 weeks ago" },
    { from: 14, label: "2 weeks ago or more" },
  ]);
}
