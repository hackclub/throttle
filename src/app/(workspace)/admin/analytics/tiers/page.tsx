import type { Metadata } from "next";
import type { ReactNode } from "react";
import { td, th, theadRow } from "@/components/admin/AdminUI";
import { AnalyticsPage, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { BarList, COLOR, Panel } from "@/components/analytics/Charts";
import { MakerLink, MiniStats, ProjectLink } from "@/components/analytics/Stats";
import { NONE, decimal, hours, percent, plural, whole } from "@/components/analytics/format";
import { cx } from "@/components/ui/cx";
import type { Params } from "@/lib/analytics/filters";
import { ratio, sum } from "@/lib/analytics/math";
import { tierStats, type TierRow, type TierStats } from "@/lib/analytics/tiers";
import { TIERS, formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Projects and tiers · Analytics · Admin · Throttle" };

export default function AnalyticsTiersPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="tiers" searchParams={searchParams}>
      {(context) => <Tiers {...context} />}
    </AnalyticsPage>
  );
}

const number = cx(td, "text-right font-mono whitespace-nowrap tabular-nums");
const heading = cx(th, "text-right");
const empty = "py-6 text-center text-sm text-hc-muted";

const money = (cents: number | null) => (cents === null ? NONE : formatUSD(cents));

const COLUMNS: { label: string; value: (r: TierRow) => ReactNode; total?: (rows: TierRow[]) => ReactNode }[] = [
  { label: "Projects", value: (r) => whole(r.projects), total: (rows) => whole(sum(rows.map((r) => r.projects))) },
  { label: "Funded", value: (r) => whole(r.funded), total: (rows) => whole(sum(rows.map((r) => r.funded))) },
  { label: "Approval rate", value: (r) => percent(r.approvalRate) },
  { label: "Airborne", value: (r) => whole(r.airborne), total: (rows) => whole(sum(rows.map((r) => r.airborne))) },
  { label: "Hours", value: (r) => hours(r.hours), total: (rows) => hours(sum(rows.map((r) => r.hours))) },
  { label: "Average / median", value: (r) => `${decimal(r.averageHours)} / ${hours(r.medianHours)}` },
  { label: "Top $/h", value: (r) => money(r.rateCents) },
  { label: "Paid $/h", value: (r) => money(r.paidRateCents) },
  {
    label: "Hours cut",
    value: (r) => (
      <>
        {hours(r.cuts.hours)} <span className="text-hc-muted">({percent(r.cuts.rate)})</span>
      </>
    ),
    total: (rows) => hours(sum(rows.map((r) => r.cuts.hours))),
  },
  { label: "Cut in", value: (r) => `${whole(r.cuts.cut)} of ${whole(r.cuts.reviews)}` },
  { label: "Grants", value: (r) => formatUSD(r.grantCents), total: (rows) => formatUSD(sum(rows.map((r) => r.grantCents))) },
  { label: "Fuel", value: (r) => whole(r.fuel), total: (rows) => whole(sum(rows.map((r) => r.fuel))) },
];

function TierTable({ rows }: { rows: TierRow[] }) {
  if (rows.every((r) => r.projects === 0)) return <p className={empty}>No projects yet</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>Tier</th>
            {COLUMNS.map((c) => (
              <th key={c.label} scope="col" className={heading}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.tier}>
              <th scope="row" className={cx(td, "text-left font-medium whitespace-nowrap")}>
                {TIERS[r.tier].name}
                <span className="block text-xs font-normal text-hc-muted">{TIERS[r.tier].blurb}</span>
              </th>
              {COLUMNS.map((c) => (
                <td key={c.label} className={number}>{c.value(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-line font-medium">
          <tr>
            <th scope="row" className={cx(td, "text-left")}>Total</th>
            {COLUMNS.map((c) => (
              <td key={c.label} className={number}>{c.total?.(rows)}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function BiggestCuts({ rows }: { rows: TierStats["biggestCuts"] }) {
  if (rows.length === 0) return <p className={empty}>No cuts yet</p>;
  return (
    <div className="max-h-[32rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className={theadRow}>
            <th scope="col" className={th}>Project</th>
            <th scope="col" className={th}>Review</th>
            <th scope="col" className={heading}>Sent in</th>
            <th scope="col" className={heading}>Approved</th>
            <th scope="col" className={heading}>Cut</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.review.id}>
              <th scope="row" className={cx(td, "text-left font-normal")}>
                <div className="flex max-w-44 flex-col">
                  <ProjectLink project={r.project} />
                  <MakerLink maker={r.maker} className="text-xs text-hc-muted" />
                </div>
              </th>
              <td className={td}>{r.review.kind === "design" ? "Design" : "Build"}</td>
              <td className={number}>{hours(r.review.claimed)}</td>
              <td className={number}>{hours(r.review.approved)}</td>
              <td className={number}>
                {hours(r.hours)} <span className="text-hc-muted">({percent(r.rate)})</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tiers({ scope }: AnalyticsContext) {
  const t = tierStats(scope);
  const { cuts, complete } = t;
  const share = (n: number) => percent(ratio(n, complete.total));
  const of = (n: number) => `${whole(n)} of ${whole(complete.total)}`;

  return (
    <>
      <Panel
        title="Tiers side by side"
        note="Top is the most a tier pays per design hour, and paid is what grants really came to. Cut in counts approved reviews where hours were taken off."
        flush
      >
        <TierTable rows={t.rows} />
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel
          title="Hours cut in review"
          note="Hours sent in minus hours the reviewer approved, on approved reviews only."
        >
          <div className="space-y-5">
            <MiniStats
              items={[
                { label: "Hours cut", value: hours(cuts.hours) },
                { label: "Share of hours sent in", value: percent(cuts.rate) },
                { label: "Reviews with a cut", value: `${whole(cuts.cut)} of ${whole(cuts.reviews)}` },
                { label: "Hours approved", value: hours(cuts.approved), note: `Of ${hours(cuts.claimed)} sent in` },
                { label: "Average cut", value: hours(cuts.averageCut), note: "When there was one" },
              ]}
            />
            <BarList rows={t.cutBands} color={COLOR.returned} empty="No reviews yet" />
          </div>
        </Panel>
        <Panel title="Biggest cuts" flush>
          <BiggestCuts rows={t.biggestCuts} />
        </Panel>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel
          title="Hours per project"
          note={
            t.hours.average === null
              ? undefined
              : `The average is ${hours(t.hours.average)} and the median is ${hours(t.hours.median)}. One project in ten has ${hours(t.hours.p90)} or more.`
          }
        >
          <BarList rows={complete.total ? t.hourBands : []} empty="No projects yet" />
        </Panel>
        <Panel title="What projects have" note={`Out of ${plural(complete.total, "project")}.`}>
          <div className="space-y-5">
            <MiniStats
              items={[
                { label: "Repo link", value: share(complete.repo), note: of(complete.repo) },
                { label: "Cover image", value: share(complete.cover), note: of(complete.cover) },
                { label: "A journal entry", value: share(complete.journal), note: of(complete.journal) },
                { label: "Hackatime linked", value: share(complete.hackatime), note: of(complete.hackatime) },
              ]}
            />
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Where the code lives</h3>
              <BarList rows={t.hosts.map((h) => ({ ...h, key: h.label, note: share(h.count) }))} empty="No projects yet" />
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
