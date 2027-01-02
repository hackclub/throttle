import { hoursOf, type Scope } from "./filters";
import { gapsBetween } from "./journal";
import { makerRows, type MakerRow } from "./makers";
import { median, rankIn, ratio, sum, type Rank } from "./math";
import { cutsIn, type Cuts } from "./tiers";
import type { Entry, Maker, ProjectRow, ReviewRow, SubmissionRow } from "./types";

// One project or maker next to everyone else. Pass an unfiltered scope. Ranks are
// only among those with hours, since most drafts have none.

export type Habits = {
  entries: number;
  medianHours: number | null;
  medianWords: number | null;
  medianGap: number | null;
};

function habits(entries: Entry[]): Habits {
  return {
    entries: entries.length,
    medianHours: median(entries.map((e) => e.minutes / 60)),
    medianWords: median(entries.map((e) => e.words)),
    medianGap: median(gapsBetween(entries)),
  };
}

export type ProjectComparison = {
  project: ProjectRow;
  maker: Maker | null;
  hours: number;
  design: number;
  build: number;
  ranks: { label: string; rank: Rank | null }[];
  tierMedianHours: number | null;
  allMedianHours: number | null;
  /** Of everything its maker logged. */
  shareOfMaker: number | null;
  cuts: Cuts;
  tierCuts: Cuts;
  allCuts: Cuts;
  habits: Habits;
  allHabits: Habits;
  /** Oldest first. */
  reviews: ReviewRow[];
  submissions: SubmissionRow[];
  siblings: { project: ProjectRow; hours: number }[];
};

export function compareProject(scope: Scope, id: string): ProjectComparison | null {
  const project = scope.project.get(id);
  if (!project) return null;
  const hours = hoursOf(scope, id);
  const withHours = scope.projects.filter((p) => hoursOf(scope, p.id) > 0);
  const tier = withHours.filter((p) => p.tier === project.tier);
  const hoursIn = (list: ProjectRow[]) => list.map((p) => hoursOf(scope, p.id));
  const entriesIn = (list: ProjectRow[]) => list.map((p) => scope.entriesOf.get(p.id)?.length ?? 0);
  const entries = scope.entriesOf.get(id) ?? [];
  const mine = scope.projects.filter((p) => p.ownerId === project.ownerId);
  const reviews = scope.reviewsOf.get(id) ?? [];
  const tierIds = new Set(scope.projects.filter((p) => p.tier === project.tier).map((p) => p.id));
  const rank = (value: number, list: number[]) => (hours > 0 ? rankIn(value, list) : null);
  return {
    project,
    maker: scope.maker.get(project.ownerId) ?? null,
    hours,
    design: (scope.minutes.get(id)?.design ?? 0) / 60,
    build: (scope.minutes.get(id)?.build ?? 0) / 60,
    ranks: [
      { label: `Hours in Tier ${project.tier}`, rank: rank(hours, hoursIn(tier)) },
      { label: "Hours on Throttle", rank: rank(hours, hoursIn(withHours)) },
      { label: `Journal entries in Tier ${project.tier}`, rank: rank(entries.length, entriesIn(tier)) },
      { label: "Journal entries on Throttle", rank: rank(entries.length, entriesIn(withHours)) },
    ],
    tierMedianHours: median(hoursIn(tier)),
    allMedianHours: median(hoursIn(withHours)),
    shareOfMaker: ratio(hours, sum(hoursIn(mine))),
    cuts: cutsIn(reviews),
    tierCuts: cutsIn(scope.reviews.filter((r) => tierIds.has(r.projectId))),
    allCuts: cutsIn(scope.reviews),
    habits: habits(entries),
    allHabits: habits(scope.entries),
    reviews,
    submissions: scope.submissionsOf.get(id) ?? [],
    siblings: mine
      .filter((p) => p.id !== id)
      .map((p) => ({ project: p, hours: hoursOf(scope, p.id) }))
      .sort((a, b) => b.hours - a.hours),
  };
}

export type MakerComparison = {
  row: MakerRow;
  ranks: { label: string; rank: Rank | null }[];
  allCuts: Cuts;
  hoursEach: number | null;
  allHoursEach: number | null;
  approvalRate: number | null;
  allApprovalRate: number | null;
  habits: Habits;
  allHabits: Habits;
  /** Newest first. */
  reviews: { review: ReviewRow; project: ProjectRow }[];
  projects: { project: ProjectRow; hours: number; entries: number }[];
};

/** Null for someone who doesn't exist or has no projects. */
export function compareMaker(scope: Scope, number: number): MakerComparison | null {
  const rows = makerRows(scope);
  const row = rows.find((r) => r.maker.number === number);
  if (!row) return null;
  const withHours = rows.filter((r) => r.hours > 0);
  const rank = (value: (r: MakerRow) => number) => (row.hours > 0 ? rankIn(value(row), withHours.map(value)) : null);
  const projects = scope.projects
    .filter((p) => p.ownerId === row.maker.id)
    .map((p) => ({ project: p, hours: hoursOf(scope, p.id), entries: scope.entriesOf.get(p.id)?.length ?? 0 }))
    .sort((a, b) => b.hours - a.hours);
  const reviews = projects.flatMap(({ project }) =>
    (scope.reviewsOf.get(project.id) ?? []).map((review) => ({ review, project })),
  );
  const approvalRate = (list: ReviewRow[]) => ratio(list.filter((r) => r.result === "approved").length, list.length);
  return {
    row,
    ranks: [
      { label: "Hours", rank: rank((r) => r.hours) },
      { label: "Projects", rank: rank((r) => r.projects) },
      { label: "Funded projects", rank: row.funded > 0 ? rank((r) => r.funded) : null },
      { label: "Longest streak", rank: row.longestStreak > 0 ? rank((r) => r.longestStreak) : null },
    ],
    allCuts: cutsIn(scope.reviews),
    hoursEach: ratio(row.hours, row.projects),
    allHoursEach: ratio(sum(rows.map((r) => r.hours)), sum(rows.map((r) => r.projects))),
    approvalRate: approvalRate(reviews.map((r) => r.review)),
    allApprovalRate: approvalRate(scope.reviews),
    habits: habits(scope.entries.filter((e) => scope.project.get(e.projectId)?.ownerId === row.maker.id)),
    allHabits: habits(scope.entries),
    reviews: reviews.sort((a, b) => b.review.createdAt - a.review.createdAt),
    projects,
  };
}
