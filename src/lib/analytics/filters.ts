import type { ProjectStatus } from "@/lib/status";
import { STATUS_LABEL } from "@/lib/status";
import { isTier, type Tier } from "@/lib/tiers";
import { DAY_MS, groupBy, sum } from "./math";
import type { Dataset, Entry, Maker, ProjectRow, ReviewRow, SubmissionRow } from "./types";

// The filter row above every analytics page. It picks projects, and everything
// else on the page is about those.

export const WINDOWS = [7, 30, 90] as const;

export type Filters = {
  tier: Tier | null;
  status: ProjectStatus | null;
  /** Only projects started in the last this many days. */
  days: (typeof WINDOWS)[number] | null;
  q: string;
  /** Leaves out hours nobody could have worked. On unless it's turned off. */
  guard: boolean;
};

export type Params = Record<string, string | string[] | undefined>;

export const one = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export function parseFilters(params: Params): Filters {
  const tier = Number(one(params.tier));
  const status = one(params.status);
  const days = Number(one(params.days));
  return {
    tier: isTier(tier) ? tier : null,
    status: status && Object.hasOwn(STATUS_LABEL, status) ? (status as ProjectStatus) : null,
    days: WINDOWS.find((w) => w === days) ?? null,
    q: (one(params.q) ?? "").trim().slice(0, 100),
    guard: one(params.guard) !== "off",
  };
}

/** The same filters as URL parameters, leaving out the ones that aren't set. */
export function filterParams(f: Filters): Record<string, string | undefined> {
  return {
    tier: f.tier ? String(f.tier) : undefined,
    status: f.status ?? undefined,
    days: f.days ? String(f.days) : undefined,
    q: f.q || undefined,
    guard: f.guard ? undefined : "off",
  };
}

export const isFiltered = (f: Filters): boolean => !!(f.tier || f.status || f.days || f.q);

/** More than this in one journal entry, or from Hackatime on one project, is a typo or broken data. */
export const MAX_ENTRY_HOURS = 100;
export const MAX_PROJECT_HOURS = 1000;

export type Minutes = { design: number; build: number; total: number };

/** The projects the filters picked and everything that belongs to them. */
export type Scope = {
  now: number;
  projects: ProjectRow[];
  entries: Entry[];
  submissions: SubmissionRow[];
  reviews: ReviewRow[];
  project: Map<string, ProjectRow>;
  maker: Map<string, Maker>;
  /** Journal and Hackatime time of each project. */
  minutes: Map<string, Minutes>;
  entriesOf: Map<string, Entry[]>;
  reviewsOf: Map<string, ReviewRow[]>;
  submissionsOf: Map<string, SubmissionRow[]>;
  /** How many hour values the guard left out. */
  guarded: number;
  /** Before any filter. */
  all: Dataset;
};

function matches(p: ProjectRow, makerName: string, q: string): boolean {
  const id = /^#(\d+)$/.exec(q);
  if (id) return p.id === id[1];
  const text = q.toLowerCase();
  return p.id === q || p.title.toLowerCase().includes(text) || makerName.toLowerCase().includes(text);
}

export function applyFilters(all: Dataset, f: Filters): Scope {
  const maker = new Map(all.makers.map((m) => [m.id, m]));
  const since = f.days ? all.now - f.days * DAY_MS : -Infinity;
  let guarded = 0;

  const projects = all.projects
    .filter(
      (p) =>
        (!f.tier || p.tier === f.tier) &&
        (!f.status || p.status === f.status) &&
        p.createdAt >= since &&
        (!f.q || matches(p, maker.get(p.ownerId)?.name ?? "", f.q)),
    )
    .map((p) => {
      if (!f.guard || p.hackatimeDesign + p.hackatimeBuild <= MAX_PROJECT_HOURS * 60) return p;
      guarded++;
      return { ...p, hackatimeDesign: 0, hackatimeBuild: 0 };
    });
  const project = new Map(projects.map((p) => [p.id, p]));
  const mine = <T extends { projectId: string }>(rows: T[]) => rows.filter((row) => project.has(row.projectId));

  const entries = mine(all.entries).filter((e) => {
    if (!f.guard || e.minutes <= MAX_ENTRY_HOURS * 60) return true;
    guarded++;
    return false;
  });
  const submissions = mine(all.submissions);
  const reviews = mine(all.reviews);
  const entriesOf = groupBy(entries, (e) => e.projectId);

  return {
    now: all.now,
    projects,
    entries,
    submissions,
    reviews,
    project,
    maker,
    minutes: new Map(
      projects.map((p) => {
        const own = entriesOf.get(p.id) ?? [];
        const phase = (name: Entry["phase"]) => sum(own.filter((e) => e.phase === name).map((e) => e.minutes));
        const design = phase("design") + p.hackatimeDesign;
        const build = phase("build") + p.hackatimeBuild;
        return [p.id, { design, build, total: design + build }];
      }),
    ),
    entriesOf,
    reviewsOf: groupBy(reviews, (r) => r.projectId),
    submissionsOf: groupBy(submissions, (s) => s.projectId),
    guarded,
    all,
  };
}

/** A project's hours. */
export const hoursOf = (scope: Scope, projectId: string): number => (scope.minutes.get(projectId)?.total ?? 0) / 60;
