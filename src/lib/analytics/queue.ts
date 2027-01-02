import { DAY_MS, bands, groupBy, mean, median, ratio, type Band } from "./math";
import { hoursOf, type Scope } from "./filters";
import { bucketsFor, within, type Bucket, type RangeKey } from "./time";
import type { Maker, ProjectRow, ReviewRow, SubmissionRow } from "./types";

// Reviews, the queue and how long everything takes.

export type Outcomes = { total: number; approved: number; returned: number; rejected: number };

export function outcomes(reviews: ReviewRow[]): Outcomes {
  const n = (result: ReviewRow["result"]) => reviews.filter((r) => r.result === result).length;
  return { total: reviews.length, approved: n("approved"), returned: n("returned"), rejected: n("rejected") };
}

const between = <T extends { createdAt: number }>(rows: T[], start: number, end: number) =>
  rows.filter((row) => row.createdAt >= start && row.createdAt < end);

/** Rows from the last `days` days, and from the same number of days before that. */
export function lastAndPrior<T extends { createdAt: number }>(rows: T[], now: number, days: number): [T[], T[]] {
  const span = days * DAY_MS;
  return [rows.filter((row) => row.createdAt >= now - span), between(rows, now - 2 * span, now - span)];
}

// ---- Trends ------------------------------------------------------------------

export type ReviewBucket = Bucket & Outcomes;
export type SubmissionBucket = Bucket & { design: number; build: number; again: number };

export function firstMoment(scope: Scope): number {
  return Math.min(
    scope.now,
    ...scope.projects.map((p) => p.createdAt),
    ...(scope.entries[0] ? [scope.entries[0].createdAt] : []),
  );
}

export function reviewTrend(scope: Scope, range: RangeKey): ReviewBucket[] {
  return bucketsFor(range, scope.now, firstMoment(scope)).map((b) => ({
    ...b,
    ...outcomes(scope.reviews.filter((r) => within(r.createdAt, b))),
  }));
}

/** Ids of submissions that weren't the first try at that review. */
function resubmitted(submissions: SubmissionRow[]): Set<string> {
  const again = new Set<string>();
  for (const tries of groupBy(submissions, (s) => `${s.projectId} ${s.kind}`).values()) {
    for (const s of tries.slice(1)) again.add(s.id);
  }
  return again;
}

export function submissionTrend(scope: Scope, range: RangeKey): SubmissionBucket[] {
  const again = resubmitted(scope.submissions);
  return bucketsFor(range, scope.now, firstMoment(scope)).map((b) => {
    const inside = scope.submissions.filter((s) => within(s.createdAt, b));
    return {
      ...b,
      design: inside.filter((s) => s.kind === "design" && !again.has(s.id)).length,
      build: inside.filter((s) => s.kind === "flight" && !again.has(s.id)).length,
      again: inside.filter((s) => again.has(s.id)).length,
    };
  });
}

export type Pulse = {
  day: Outcomes;
  priorDay: Outcomes;
  week: Outcomes;
  priorWeek: Outcomes;
  month: Outcomes;
  /** Reviews a week over the 4 weeks before this one, or null while there aren't 4 yet. */
  baseline: number | null;
  submittedWeek: number;
  /** Sent in minus reviewed over 7 days. Above 0 means the queue grew. */
  flow: number;
  /** "Steady" is within 10% of the week before. Null until there's something to compare. */
  trend: "up" | "down" | "steady" | null;
  /** Weekday with the most reviews in 30 days, 0 is Sunday. */
  busiestDay: { weekday: number; count: number } | null;
};

export function reviewPulse(scope: Scope): Pulse {
  const { now, reviews } = scope;
  const [day, priorDay] = lastAndPrior(reviews, now, 1);
  const [week, priorWeek] = lastAndPrior(reviews, now, 7);
  const [month] = lastAndPrior(reviews, now, 30);
  const old = firstMoment(scope) <= now - 35 * DAY_MS;
  const submittedWeek = lastAndPrior(scope.submissions, now, 7)[0].length;
  const change = ratio(week.length - priorWeek.length, priorWeek.length);
  const perDay = new Map<number, number>();
  for (const r of month) {
    const weekday = new Date(r.createdAt).getUTCDay();
    perDay.set(weekday, (perDay.get(weekday) ?? 0) + 1);
  }
  const [busiest] = [...perDay].sort((a, b) => b[1] - a[1]);
  return {
    day: outcomes(day),
    priorDay: outcomes(priorDay),
    week: outcomes(week),
    priorWeek: outcomes(priorWeek),
    month: outcomes(month),
    baseline: old ? between(reviews, now - 35 * DAY_MS, now - 7 * DAY_MS).length / 4 : null,
    submittedWeek,
    flow: submittedWeek - week.length,
    trend: change === null ? null : Math.abs(change) <= 0.1 ? "steady" : change > 0 ? "up" : "down",
    busiestDay: busiest ? { weekday: busiest[0], count: busiest[1] } : null,
  };
}

// ---- The queue ---------------------------------------------------------------

export type Waiting = {
  submission: SubmissionRow;
  project: ProjectRow;
  maker: Maker | null;
  hours: number;
  waited: number;
  /** From now until it's probably reviewed, or null without enough reviews to tell. */
  left: number | null;
  /** Submissions sent in later for the same kind of review that were reviewed first. */
  skippedBy: number;
  attempt: number;
};

export type Queue = {
  waiting: Waiting[];
  averageWait: number | null;
  medianWait: number | null;
  oldest: number | null;
  skipped: number;
  /** Reviews a day, from the last 7 days or else the last 30. Null with fewer than 5 in both. */
  pace: { perDay: number; days: 7 | 30 } | null;
  /** How long the whole queue takes at that pace. */
  clears: number | null;
  turnaround: Turnaround;
};

export type Turnaround = { count: number; median: number | null; average: number | null };

export const waitOf = (r: ReviewRow): number => Math.max(0, r.createdAt - r.submittedAt);

export function turnaround(reviews: ReviewRow[]): Turnaround {
  const waits = reviews.map(waitOf);
  return { count: waits.length, median: median(waits), average: mean(waits) };
}

/**
 * Longest wait first. The queue is shared, so the pace and places in line come
 * from everything that's waiting, even when a filter shows only part of it.
 */
export function queue(scope: Scope): Queue {
  const { now, all } = scope;
  const line = all.submissions.filter((s) => s.status === "pending").sort((a, b) => a.createdAt - b.createdAt);
  const recent = (days: number) => lastAndPrior(all.reviews, now, days)[0].length;
  const days = recent(7) >= 5 ? 7 : recent(30) >= 5 ? 30 : null;
  const pace = days ? { perDay: recent(days) / days, days: days as 7 | 30 } : null;

  const waiting = line.flatMap((submission, place): Waiting[] => {
    const project = scope.project.get(submission.projectId);
    if (!project) return [];
    return [
      {
        submission,
        project,
        maker: scope.maker.get(project.ownerId) ?? null,
        hours: hoursOf(scope, project.id),
        waited: Math.max(0, now - submission.createdAt),
        left: pace ? ((place + 1) / pace.perDay) * DAY_MS : null,
        skippedBy: all.reviews.filter((r) => r.kind === submission.kind && r.submittedAt > submission.createdAt).length,
        attempt: (scope.submissionsOf.get(project.id) ?? []).filter(
          (s) => s.kind === submission.kind && s.createdAt <= submission.createdAt,
        ).length,
      },
    ];
  });
  const waits = waiting.map((w) => w.waited);
  return {
    waiting,
    averageWait: mean(waits),
    medianWait: median(waits),
    oldest: waits.length ? Math.max(...waits) : null,
    skipped: waiting.filter((w) => w.skippedBy > 0).length,
    pace,
    clears: pace ? (line.length / pace.perDay) * DAY_MS : null,
    turnaround: turnaround(scope.reviews),
  };
}

// ---- From first idea to the air ----------------------------------------------

export type Lifecycle = {
  steps: { label: string; count: number; median: number | null; average: number | null }[];
  /** Days from starting to an approved Build Review. */
  toAirborne: Band[];
  latest: { review: ReviewRow; project: ProjectRow; maker: Maker | null; reviewer: Maker | null }[];
};

export function lifecycle(scope: Scope): Lifecycle {
  const step = (label: string, spans: (number | null)[]) => {
    const known = spans.filter((s): s is number => s !== null && s >= 0);
    return { label, count: known.length, median: median(known), average: mean(known) };
  };
  const times = scope.projects.map((p) => {
    const approvedAt = (kind: ReviewRow["kind"]) =>
      scope.reviewsOf.get(p.id)?.find((r) => r.kind === kind && r.result === "approved")?.createdAt ?? null;
    return {
      started: p.createdAt,
      firstEntry: scope.entriesOf.get(p.id)?.[0]?.createdAt ?? null,
      sent: scope.submissionsOf.get(p.id)?.find((s) => s.kind === "design")?.createdAt ?? null,
      funded: approvedAt("design"),
      airborne: approvedAt("flight"),
    };
  });
  const span = (from: number | null, to: number | null) => (from === null || to === null ? null : to - from);
  const toAirborne = times.map((t) => span(t.started, t.airborne)).filter((s): s is number => s !== null);
  return {
    steps: [
      step("Started to first journal entry", times.map((t) => span(t.started, t.firstEntry))),
      step("Started to Design Review", times.map((t) => span(t.started, t.sent))),
      step("Design Review to funded", times.map((t) => span(t.sent, t.funded))),
      step("Funded to airborne", times.map((t) => span(t.funded, t.airborne))),
      step("Started to airborne", times.map((t) => span(t.started, t.airborne))),
    ],
    toAirborne: bands(
      toAirborne.map((s) => s / DAY_MS),
      [
        { from: 0, label: "Under a week" },
        { from: 7, label: "1 to 2 weeks" },
        { from: 14, label: "2 to 4 weeks" },
        { from: 28, label: "4 to 8 weeks" },
        { from: 56, label: "8 weeks or more" },
      ],
    ),
    latest: scope.reviews.slice(-10).reverse().flatMap((review) => {
      const project = scope.project.get(review.projectId);
      if (!project) return [];
      return [
        {
          review,
          project,
          maker: scope.maker.get(project.ownerId) ?? null,
          reviewer: scope.maker.get(review.reviewerId) ?? null,
        },
      ];
    }),
  };
}

// ---- What reviews say --------------------------------------------------------

/** What feedback is about, by the words in it. One review can be about several. */
const THEMES: { label: string; words: RegExp }[] = [
  { label: "Journal and hours", words: /\b(journals?|entry|entries|hours?|lapses?|timelapses?|hackatime|deflat\w*)\b/i },
  { label: "Parts list and cost", words: /\b(boms?|parts? list|costs?|prices?|links?|shipping|budget|cheaper)\b/i },
  { label: "README and repo", words: /\b(readme|repo|repository|github|commits?|docs|documentation|licen[sc]e)\b/i },
  { label: "CAD and 3D files", words: /\b(cad|step files?|\.?step|stl|stls|onshape|fusion|tinkercad|3d|models?|assembly)\b/i },
  { label: "Electronics", words: /\b(pcbs?|schematics?|gerbers?|wiring|kicad|easyeda|circuits?|traces?|esc|flight controller)\b/i },
  { label: "Firmware and code", words: /\b(firmware|code|software|betaflight|ardupilot|inav|arduino|script)\b/i },
  { label: "Photos and video", words: /\b(photos?|pictures?|images?|videos?|footage|cover|screenshots?|demo)\b/i },
  { label: "Will it fly", words: /\b(thrust|lift|weight|wing ?loading|balance|cg|motors?|props?|propellers?|batter(y|ies)|lipo|stall)\b/i },
  { label: "AI use", words: /\b(ai|chatgpt|gpt|claude|gemini|copilot|ai-generated|generated)\b/i },
  { label: "Safety", words: /\b(safety|unsafe|danger\w*|fire|legal|goggles|regulations?)\b/i },
];

export type Insights = {
  outcomes: Outcomes;
  /** Approved first time, out of every first try that got a decision. */
  firstTry: { part: number; whole: number };
  /** Design or Build Reviews that took two decisions or more. */
  multiPass: { part: number; whole: number };
  passesToApproval: number | null;
  themes: { label: string; count: number }[];
  /** Sent back or rejected reviews with feedback, which is what themes counts. */
  themed: number;
  reviewers: {
    reviewer: Maker | null;
    outcomes: Outcomes;
    /** Approvals where the hours went down. */
    cuts: number;
    medianWait: number | null;
    topTheme: string | null;
  }[];
  /** Most decisions first. Only those with at least two. */
  trails: { project: ProjectRow; maker: Maker | null; kind: ReviewRow["kind"]; results: ReviewRow["result"][] }[];
};

const themesOf = (r: ReviewRow): string[] => THEMES.filter((t) => t.words.test(r.feedback ?? "")).map((t) => t.label);

function countThemes(reviews: ReviewRow[]): { label: string; count: number }[] {
  const named = reviews.flatMap(themesOf);
  return THEMES.map(({ label }) => ({ label, count: named.filter((n) => n === label).length }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count);
}

export function insights(scope: Scope): Insights {
  const { reviews } = scope;
  const passes = [...groupBy(reviews, (r) => `${r.projectId} ${r.kind}`).values()];
  const toApproval = passes.map((p) => p.findIndex((r) => r.result === "approved") + 1).filter((n) => n > 0);
  const notApproved = reviews.filter((r) => r.result !== "approved" && r.feedback);
  return {
    outcomes: outcomes(reviews),
    firstTry: { part: passes.filter((p) => p[0].result === "approved").length, whole: passes.length },
    multiPass: { part: passes.filter((p) => p.length > 1).length, whole: passes.length },
    passesToApproval: mean(toApproval),
    themes: countThemes(notApproved),
    themed: notApproved.length,
    reviewers: [...groupBy(reviews, (r) => r.reviewerId)]
      .map(([id, own]) => ({
        reviewer: scope.maker.get(id) ?? null,
        outcomes: outcomes(own),
        cuts: own.filter(wasCut).length,
        medianWait: median(own.map(waitOf)),
        topTheme: countThemes(own.filter((r) => r.result !== "approved"))[0]?.label ?? null,
      }))
      .sort((a, b) => b.outcomes.total - a.outcomes.total),
    trails: passes
      .filter((p) => p.length > 1)
      .sort((a, b) => b.length - a.length || b[b.length - 1].createdAt - a[a.length - 1].createdAt)
      .flatMap((p) => {
        const project = scope.project.get(p[0].projectId);
        if (!project) return [];
        return [
          {
            project,
            maker: scope.maker.get(project.ownerId) ?? null,
            kind: p[0].kind,
            results: p.map((r) => r.result),
          },
        ];
      }),
  };
}

/** Hours a reviewer took off. Rounding leaves tiny differences, so those don't count. */
export const cutOf = (r: ReviewRow): number => {
  const cut = r.result === "approved" ? r.claimed - r.approved : 0;
  return cut > 0.01 ? cut : 0;
};
export const wasCut = (r: ReviewRow): boolean => cutOf(r) > 0;
