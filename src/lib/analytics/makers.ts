import { STREAK_BONUSES, resolutionDays, resolutionDaysLeft, streakDay, streakFrom } from "@/lib/streaks";
import { DAY_MS, gini, groupBy, mean, ratio, sum } from "./math";
import { hoursOf, type Scope } from "./filters";
import { outcomes } from "./queue";
import { cutsIn, type Cuts } from "./tiers";
import type { Maker, ResolutionRow } from "./types";

// Who is building. Only people with a project that the filters picked.

export type MakerRow = {
  maker: Maker;
  projects: number;
  /** Projects with an approved Design Review. */
  funded: number;
  airborne: number;
  hours: number;
  cuts: Cuts;
  fuel: number;
  grantCents: number;
  /** From everything they've journaled, whatever the filters say. */
  streak: number;
  longestStreak: number;
  lastEntry: number | null;
};

export const MAKER_SORTS = [
  { key: "hours", label: "Hours" },
  { key: "funded", label: "Funded" },
  { key: "fuel", label: "Fuel" },
  { key: "cut", label: "Hours cut" },
  { key: "streak", label: "Streak" },
] as const;

export type MakerSort = (typeof MAKER_SORTS)[number]["key"];

export const parseMakerSort = (value: string | undefined): MakerSort =>
  MAKER_SORTS.find((s) => s.key === value)?.key ?? "hours";

const sortValue: Record<MakerSort, (row: MakerRow) => number> = {
  hours: (r) => r.hours,
  funded: (r) => r.funded,
  fuel: (r) => r.fuel,
  cut: (r) => r.cuts.hours,
  streak: (r) => r.streak,
};

export function makerRows(scope: Scope): MakerRow[] {
  const entriesBy = groupBy(scope.all.entries, (e) => e.authorId);
  return [...groupBy(scope.projects, (p) => p.ownerId)].flatMap(([id, projects]) => {
    const maker = scope.maker.get(id);
    if (!maker) return [];
    const reviews = projects.flatMap((p) => scope.reviewsOf.get(p.id) ?? []);
    const approved = reviews.filter((r) => r.result === "approved");
    const own = entriesBy.get(id) ?? [];
    const streak = streakFrom(own, streakDay(new Date(scope.now), maker.timeZone));
    return [
      {
        maker,
        projects: projects.length,
        funded: approved.filter((r) => r.kind === "design").length,
        airborne: projects.filter((p) => p.status === "airborne").length,
        hours: sum(projects.map((p) => hoursOf(scope, p.id))),
        cuts: cutsIn(reviews),
        fuel: sum(approved.map((r) => r.fuel)),
        grantCents: sum(approved.map((r) => r.grantCents)),
        streak: streak.current,
        longestStreak: streak.longest,
        lastEntry: own.at(-1)?.createdAt ?? null,
      },
    ];
  });
}

export function sortMakers(rows: MakerRow[], by: MakerSort): MakerRow[] {
  const value = sortValue[by];
  return [...rows].sort((a, b) => value(b) - value(a) || b.hours - a.hours || a.maker.number - b.maker.number);
}

export type MakerGroup = {
  key: "new" | "existing" | "untracked";
  label: string;
  makers: number;
  /** Journaled in the last 7 days. */
  active: number;
  projects: number;
  hours: number;
  approvalRate: number | null;
  airborne: number;
};

export type ResolutionStatus = {
  maker: Maker;
  goalDays: number;
  doneDays: number;
  state: "kept" | "possible" | "missed";
};

export type MakerStats = {
  rows: MakerRow[];
  projectsEach: number | null;
  /** People with two projects or more, and three or more. */
  twoPlus: number;
  threePlus: number;
  withHours: number;
  hoursGini: number | null;
  active: number;
  groups: MakerGroup[];
  streaks: { label: string; count: number }[];
  /** Furthest along first. */
  resolutions: ResolutionStatus[];
};

function resolutionStatus(scope: Scope, r: ResolutionRow, rows: Map<string, MakerRow>): ResolutionStatus | null {
  const maker = rows.get(r.userId)?.maker;
  if (!maker) return null;
  const today = streakDay(new Date(scope.now), maker.timeZone);
  const streak = streakFrom(scope.all.entries.filter((e) => e.authorId === r.userId), today);
  const doneDays = resolutionDays(streak, r.startsOn);
  // Today can't count twice, so it's only still open when it isn't done yet.
  const left = resolutionDaysLeft(today) - (streak.todayDone ? 1 : 0);
  return {
    maker,
    goalDays: r.goalDays,
    doneDays,
    state: r.kept || doneDays >= r.goalDays ? "kept" : doneDays + left >= r.goalDays ? "possible" : "missed",
  };
}

export function makerStats(scope: Scope): MakerStats {
  const rows = makerRows(scope);
  const byId = new Map(rows.map((r) => [r.maker.id, r]));
  const activeIds = new Set(scope.entries.filter((e) => e.createdAt >= scope.now - 7 * DAY_MS).map((e) => e.authorId));
  const isActive = (r: MakerRow) => activeIds.has(r.maker.id);

  const group = (key: MakerGroup["key"], label: string, isNew: boolean | null): MakerGroup => {
    const own = rows.filter((r) => r.maker.isNew === isNew);
    const ids = new Set(own.map((r) => r.maker.id));
    const decided = outcomes(scope.reviews.filter((r) => ids.has(scope.project.get(r.projectId)?.ownerId ?? "")));
    return {
      key,
      label,
      makers: own.length,
      active: own.filter(isActive).length,
      projects: sum(own.map((r) => r.projects)),
      hours: sum(own.map((r) => r.hours)),
      approvalRate: ratio(decided.approved, decided.total),
      airborne: sum(own.map((r) => r.airborne)),
    };
  };

  const [short, middle, long] = STREAK_BONUSES;
  const streaks = rows.map((r) => r.streak);
  const from = (low: number, high = Infinity) => streaks.filter((s) => s >= low && s < high).length;

  return {
    rows,
    projectsEach: mean(rows.map((r) => r.projects)),
    twoPlus: rows.filter((r) => r.projects >= 2).length,
    threePlus: rows.filter((r) => r.projects >= 3).length,
    withHours: rows.filter((r) => r.hours > 0).length,
    hoursGini: gini(rows.map((r) => r.hours)),
    active: rows.filter(isActive).length,
    groups: [
      group("new", "New to Hack Club", true),
      group("existing", "Existing Hack Clubbers", false),
      group("untracked", "Not tracked", null),
    ],
    streaks: [
      { label: "No streak", count: from(0, 1) },
      { label: `1 to ${short.days - 1} days`, count: from(1, short.days) },
      { label: `${short.days} to ${middle.days - 1} days`, count: from(short.days, middle.days) },
      { label: `${middle.days} to ${long.days - 1} days`, count: from(middle.days, long.days) },
      { label: `${long.days} days or more`, count: from(long.days) },
    ],
    resolutions: scope.all.resolutions
      .map((r) => resolutionStatus(scope, r, byId))
      .filter((r): r is ResolutionStatus => r !== null)
      .sort((a, b) => b.doneDays / b.goalDays - a.doneDays / a.goalDays),
  };
}
