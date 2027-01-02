import { STATUS_LABEL, type ProjectStatus } from "@/lib/status";
import { DAY_MS, mean, median, ratio, sum } from "./math";
import { hoursOf, type Scope } from "./filters";
import { report, type DayReport } from "./changes";
import { firstMoment, outcomes } from "./queue";
import { cutsIn, type Cuts } from "./tiers";
import { bucketsFor, startOfWeek, within, type Bucket, type RangeKey } from "./time";

export type VelocityBucket = Bucket & {
  created: number;
  submitted: number;
  approved: number;
  /** Journaled. Hackatime only gives a total, not a day. */
  designHours: number;
  buildHours: number;
};

export function velocity(scope: Scope, range: RangeKey): VelocityBucket[] {
  return bucketsFor(range, scope.now, firstMoment(scope)).map((b) => {
    const entries = scope.entries.filter((e) => within(e.createdAt, b));
    const hours = (phase: "design" | "build") => sum(entries.filter((e) => e.phase === phase).map((e) => e.minutes)) / 60;
    return {
      ...b,
      created: scope.projects.filter((p) => within(p.createdAt, b)).length,
      submitted: scope.submissions.filter((s) => within(s.createdAt, b)).length,
      approved: scope.reviews.filter((r) => r.result === "approved" && within(r.createdAt, b)).length,
      designHours: hours("design"),
      buildHours: hours("build"),
    };
  });
}

export type Overview = {
  projects: number;
  makers: number;
  /** The last 24 hours, and the 24 before that. */
  lastDay: DayReport;
  dayBefore: DayReport;
  perWeek: { average: number | null; median: number | null; best: { count: number; label: string } | null };
  /** Approved out of all decided reviews. */
  approvalRate: number | null;
  /** Projects that got a grant, out of all of them, and that flew, out of the funded ones. */
  fundedRate: number | null;
  airborneRate: number | null;
  hours: number;
  approvedHours: number;
  grantCents: number;
  fuel: number;
  cuts: Cuts;
  funnel: { status: ProjectStatus; label: string; count: number }[];
  medianHours: number | null;
  entriesEach: number | null;
  noHours: number;
  /** Every maker with a project that journaled in the last 7 days. */
  activeMakers: number;
};

export function overview(scope: Scope): Overview {
  const { now, projects, reviews } = scope;
  // Weeks that are over, so a new week doesn't pull the average down.
  const weeks = bucketsFor("all", now, firstMoment(scope)).map((b) => ({
    label: b.label,
    start: b.start,
    count: projects.filter((p) => within(p.createdAt, b)).length,
  }));
  const whole = weeks.filter((w) => w.start < startOfWeek(now));
  const counted = (whole.length ? whole : weeks).map((w) => w.count);
  const best = weeks.reduce((a, b) => (b.count > a.count ? b : a), weeks[0]);
  const decided = outcomes(reviews);
  const approved = reviews.filter((r) => r.result === "approved");
  const funded = new Set(approved.filter((r) => r.kind === "design").map((r) => r.projectId));
  const airborne = projects.filter((p) => p.status === "airborne").length;
  const hours = projects.map((p) => hoursOf(scope, p.id));

  return {
    projects: projects.length,
    makers: new Set(projects.map((p) => p.ownerId)).size,
    lastDay: report(scope, now - DAY_MS, now + 1),
    dayBefore: report(scope, now - 2 * DAY_MS, now - DAY_MS),
    perWeek: {
      average: mean(counted),
      median: median(counted),
      best: best && best.count > 0 ? { count: best.count, label: best.label } : null,
    },
    approvalRate: ratio(decided.approved, decided.total),
    fundedRate: ratio(funded.size, projects.length),
    airborneRate: ratio(airborne, funded.size),
    hours: sum(hours),
    approvedHours: sum(approved.map((r) => r.approved)),
    grantCents: sum(approved.map((r) => r.grantCents)),
    fuel: sum(approved.map((r) => r.fuel)),
    cuts: cutsIn(reviews),
    funnel: (Object.keys(STATUS_LABEL) as ProjectStatus[]).map((status) => ({
      status,
      label: STATUS_LABEL[status],
      count: projects.filter((p) => p.status === status).length,
    })),
    medianHours: median(hours),
    entriesEach: ratio(scope.entries.length, projects.length),
    noHours: hours.filter((h) => h === 0).length,
    activeMakers: new Set(
      scope.entries.filter((e) => e.createdAt >= now - 7 * DAY_MS).map((e) => e.authorId),
    ).size,
  };
}
