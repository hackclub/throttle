import { TIERS, type Tier } from "@/lib/tiers";
import { bands, mean, median, percentile, ratio, sum, type Band } from "./math";
import { hoursOf, type Scope } from "./filters";
import { cutOf, outcomes } from "./queue";
import type { Maker, ProjectRow, ReviewRow } from "./types";

// Money, fuel and hours per tier, and the hours reviewers took off.

export type Cuts = {
  /** Approved reviews. */
  reviews: number;
  claimed: number;
  approved: number;
  hours: number;
  /** Hours taken off, out of the hours sent in. */
  rate: number | null;
  /** Reviews where anything was taken off. */
  cut: number;
  /** Average hours taken off when something was. */
  averageCut: number | null;
};

export function cutsIn(reviews: ReviewRow[]): Cuts {
  const approved = reviews.filter((r) => r.result === "approved");
  const cuts = approved.map(cutOf).filter((h) => h > 0);
  const claimed = sum(approved.map((r) => r.claimed));
  return {
    reviews: approved.length,
    claimed,
    approved: sum(approved.map((r) => r.approved)),
    hours: sum(cuts),
    rate: ratio(sum(cuts), claimed),
    cut: cuts.length,
    averageCut: mean(cuts),
  };
}

export type TierRow = {
  tier: Tier;
  projects: number;
  /** With an approved Design Review. */
  funded: number;
  airborne: number;
  /** Approved reviews out of all decided ones. */
  approvalRate: number | null;
  hours: number;
  averageHours: number | null;
  medianHours: number | null;
  /** US cents an hour the tier can pay at most. */
  rateCents: number;
  /** US cents an hour that grants really came to. */
  paidRateCents: number | null;
  grantCents: number;
  fuel: number;
  cuts: Cuts;
};

const approvedDesign = (r: ReviewRow) => r.kind === "design" && r.result === "approved";

function tierRow(scope: Scope, tier: Tier): TierRow {
  const projects = scope.projects.filter((p) => p.tier === tier);
  const reviews = projects.flatMap((p) => scope.reviewsOf.get(p.id) ?? []);
  const hours = projects.map((p) => hoursOf(scope, p.id));
  const decided = outcomes(reviews);
  const designs = reviews.filter(approvedDesign);
  const grantCents = sum(designs.map((r) => r.grantCents));
  return {
    tier,
    projects: projects.length,
    funded: designs.length,
    airborne: projects.filter((p) => p.status === "airborne").length,
    approvalRate: ratio(decided.approved, decided.total),
    hours: sum(hours),
    averageHours: mean(hours),
    medianHours: median(hours),
    rateCents: Math.round(TIERS[tier].rate * 100),
    paidRateCents: ratio(grantCents, sum(designs.map((r) => r.approved))),
    grantCents,
    fuel: sum(reviews.filter((r) => r.result === "approved").map((r) => r.fuel)),
    cuts: cutsIn(reviews),
  };
}

export type TierStats = {
  rows: TierRow[];
  cuts: Cuts;
  cutBands: Band[];
  /** Biggest first. */
  biggestCuts: { review: ReviewRow; project: ProjectRow; maker: Maker | null; hours: number; rate: number }[];
  hourBands: Band[];
  hours: { average: number | null; median: number | null; p90: number | null };
  hosts: { label: string; count: number }[];
  /** Out of every project. */
  complete: { repo: number; cover: number; journal: number; hackatime: number; total: number };
};

function hostOf(url: string | null): string {
  if (!url) return "No repo yet";
  const host = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
  if (host === "github.com") return "GitHub";
  if (host === "gitlab.com") return "GitLab";
  if (host === "codeberg.org") return "Codeberg";
  return "Somewhere else";
}

export function tierStats(scope: Scope): TierStats {
  const { projects, reviews } = scope;
  const hours = projects.map((p) => hoursOf(scope, p.id));
  const approved = reviews.filter((r) => r.result === "approved");
  const shares = approved.map((r) => (100 * cutOf(r)) / (r.claimed || 1));
  const hosts = new Map<string, number>();
  for (const p of projects) hosts.set(hostOf(p.repoUrl), (hosts.get(hostOf(p.repoUrl)) ?? 0) + 1);

  return {
    rows: ([1, 2, 3] as const).map((tier) => tierRow(scope, tier)),
    cuts: cutsIn(reviews),
    cutBands: bands(shares, [
      { from: 0, label: "Under 2%" },
      { from: 2, label: "2 to 15%" },
      { from: 15, label: "15 to 30%" },
      { from: 30, label: "30 to 50%" },
      { from: 50, label: "50 to 75%" },
      { from: 75, label: "75% or more" },
    ]),
    biggestCuts: approved
      .filter((r) => cutOf(r) > 0)
      .sort((a, b) => cutOf(b) - cutOf(a))
      .slice(0, 25)
      .flatMap((review) => {
        const project = scope.project.get(review.projectId);
        if (!project) return [];
        const maker = scope.maker.get(project.ownerId) ?? null;
        return [{ review, project, maker, hours: cutOf(review), rate: cutOf(review) / review.claimed }];
      }),
    hourBands: [
      { label: "None yet", count: hours.filter((h) => h === 0).length },
      ...bands(
        hours.filter((h) => h > 0),
        [
          { from: 0, label: "Under 5 h" },
          { from: 5, label: "5 to 15 h" },
          { from: 15, label: "15 to 30 h" },
          { from: 30, label: "30 to 60 h" },
          { from: 60, label: "60 to 120 h" },
          { from: 120, label: "120 h or more" },
        ],
      ),
    ],
    hours: { average: mean(hours), median: median(hours), p90: percentile(hours, 0.9) },
    hosts: [...hosts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    complete: {
      repo: projects.filter((p) => p.repoUrl).length,
      cover: projects.filter((p) => p.hasCover).length,
      journal: projects.filter((p) => scope.entriesOf.has(p.id)).length,
      hackatime: projects.filter((p) => p.hackatimeDesign + p.hackatimeBuild > 0).length,
      total: projects.length,
    },
  };
}
