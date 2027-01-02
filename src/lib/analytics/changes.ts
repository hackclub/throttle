import { DAY_MS, sum } from "./math";
import type { Scope } from "./filters";
import { firstMoment, outcomes, type Outcomes } from "./queue";
import { isoDay, startOfDay } from "./time";
import type { ProjectRow } from "./types";

// What happened when. Forge has to compare copies of its data for this. Throttle
// keeps the time of everything, so it's exact.

export type DepthPoint = { at: number; design: number; build: number; total: number };

/** How many submissions were waiting at the end of each day, and right now for today. Up to 90 days. */
export function queueDepth(scope: Scope): DepthPoint[] {
  const decidedAt = new Map(scope.reviews.map((r) => [r.submissionId, r.createdAt]));
  const today = startOfDay(scope.now);
  const first = scope.submissions[0]?.createdAt;
  if (first === undefined) return [];
  // One day earlier, so the line starts at 0.
  const start = Math.max(startOfDay(first) - DAY_MS, today - 89 * DAY_MS);
  const points: DepthPoint[] = [];
  for (let day = start; day <= today; day += DAY_MS) {
    const at = Math.min(day + DAY_MS, scope.now);
    const waiting = scope.submissions.filter((s) => {
      const decided = decidedAt.get(s.id);
      return s.createdAt < at && (decided === undefined ? s.status === "pending" : decided >= at);
    });
    const design = waiting.filter((s) => s.kind === "design").length;
    points.push({ at: day, design, build: waiting.length - design, total: waiting.length });
  }
  return points;
}

export type DayReport = {
  start: number;
  projects: number;
  submitted: number;
  reviews: Outcomes;
  entries: number;
  /** From journal entries. Hackatime only gives a total, not a day. */
  hours: number;
  grantCents: number;
  fuel: number;
  airborne: number;
};

/** Everything from `start` up to `end`. */
export function report(scope: Scope, start: number, end: number): DayReport {
  const inside = <T extends { createdAt: number }>(rows: T[]) =>
    rows.filter((row) => row.createdAt >= start && row.createdAt < end);
  const reviews = inside(scope.reviews);
  const approved = reviews.filter((r) => r.result === "approved");
  const entries = inside(scope.entries);
  return {
    start,
    projects: inside(scope.projects).length,
    submitted: inside(scope.submissions).length,
    reviews: outcomes(reviews),
    entries: entries.length,
    hours: sum(entries.map((e) => e.minutes)) / 60,
    grantCents: sum(approved.map((r) => r.grantCents)),
    fuel: sum(approved.map((r) => r.fuel)),
    airborne: approved.filter((r) => r.kind === "flight").length,
  };
}

/** Days that can be picked, newest first, as "YYYY-MM-DD". Up to 60. */
export function reportDays(scope: Scope): string[] {
  const today = startOfDay(scope.now);
  const first = Math.max(startOfDay(firstMoment(scope)), today - 59 * DAY_MS);
  const days: string[] = [];
  for (let day = today; day >= first; day -= DAY_MS) days.push(isoDay(day));
  return days;
}

/** One of reportDays(), or today. */
export function parseDay(scope: Scope, value: string | undefined): string {
  const days = reportDays(scope);
  return value && days.includes(value) ? value : days[0];
}

/** The projects with the most journaled that day. */
export function busiestProjects(scope: Scope, start: number, limit = 8): { project: ProjectRow; hours: number }[] {
  const minutes = new Map<string, number>();
  for (const e of scope.entries) {
    if (e.createdAt >= start && e.createdAt < start + DAY_MS) {
      minutes.set(e.projectId, (minutes.get(e.projectId) ?? 0) + e.minutes);
    }
  }
  return [...minutes]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .flatMap(([id, m]) => {
      const project = scope.project.get(id);
      return project ? [{ project, hours: m / 60 }] : [];
    });
}

export const CHANGE_KINDS = [
  { key: "all", label: "All" },
  { key: "started", label: "Started" },
  { key: "submitted", label: "Submitted" },
  { key: "reviewed", label: "Reviewed" },
  { key: "airborne", label: "Airborne" },
  { key: "tier", label: "Tier changes" },
  { key: "grant", label: "Grants sent" },
] as const;

export type ChangeKind = (typeof CHANGE_KINDS)[number]["key"];

export const parseChangeKind = (value: string | undefined): ChangeKind =>
  CHANGE_KINDS.find((k) => k.key === value)?.key ?? "all";

export type Change = {
  id: string;
  at: number;
  kind: Exclude<ChangeKind, "all">;
  project: ProjectRow;
  /** "Sent to Design Review", "Build Review approved", "Tier 1 to Tier 2". */
  text: string;
  /** How long it waited, for reviews. */
  waited: number | null;
};

const reviewName = (kind: "design" | "flight") => (kind === "design" ? "Design Review" : "Build Review");
const resultName = { approved: "approved", returned: "sent back", rejected: "rejected" } as const;

/** Newest first. An approved Build Review is "airborne", and every other decision is "reviewed". */
export function changeFeed(scope: Scope, kind: ChangeKind = "all"): Change[] {
  const changes: Change[] = [];
  const add = (projectId: string, change: Omit<Change, "project">) => {
    const project = scope.project.get(projectId);
    if (project && (kind === "all" || kind === change.kind)) changes.push({ ...change, project });
  };
  for (const p of scope.projects) {
    add(p.id, { id: `p${p.id}`, at: p.createdAt, kind: "started", text: "Started", waited: null });
  }
  const tries = new Map<string, number>();
  for (const s of scope.submissions) {
    const key = `${s.projectId} ${s.kind}`;
    const attempt = (tries.get(key) ?? 0) + 1;
    tries.set(key, attempt);
    add(s.projectId, {
      id: `s${s.id}`,
      at: s.createdAt,
      kind: "submitted",
      text: `Sent to ${reviewName(s.kind)}${attempt > 1 ? `, try ${attempt}` : ""}`,
      waited: null,
    });
  }
  for (const r of scope.reviews) {
    const flew = r.kind === "flight" && r.result === "approved";
    add(r.projectId, {
      id: `r${r.id}`,
      at: r.createdAt,
      kind: flew ? "airborne" : "reviewed",
      text: `${reviewName(r.kind)} ${resultName[r.result]}`,
      waited: Math.max(0, r.createdAt - r.submittedAt),
    });
  }
  for (const e of scope.all.events) {
    add(e.projectId, {
      id: `e${e.id}`,
      at: e.createdAt,
      kind: e.kind === "tier" ? "tier" : "grant",
      text: e.kind === "tier" ? `Tier ${e.from ?? "?"} to Tier ${e.to ?? "?"}` : "Grant sent",
      waited: null,
    });
  }
  return changes.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}
