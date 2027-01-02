import type { Metadata } from "next";
import { AnalyticsPage, Choices, RangePicker, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { BarList, COLOR, ColumnChart, Panel } from "@/components/analytics/Charts";
import { MiniStats, StatCard, StatCards, Strip } from "@/components/analytics/Stats";
import { NONE, change, decimal, hours, percent, plural, span, whole } from "@/components/analytics/format";
import type { Params } from "@/lib/analytics/filters";
import { overview, velocity } from "@/lib/analytics/overview";
import { queue, reviewPulse } from "@/lib/analytics/queue";
import { parseRange } from "@/lib/analytics/time";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Analytics · Admin · Throttle" };

export default function AnalyticsOverviewPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="overview" searchParams={searchParams} own={["range", "show"]}>
      {(context) => <Overview {...context} />}
    </AnalyticsPage>
  );
}

function Overview({ scope, param, href }: AnalyticsContext) {
  const o = overview(scope);
  const q = queue(scope);
  const pulse = reviewPulse(scope);
  const range = parseRange(param("range"));
  const showHours = param("show") === "hours";
  const buckets = velocity(scope, range);
  const day = o.lastDay;

  return (
    <>
      <Strip
        label="Last 24 hours"
        items={[
          { label: "New projects", value: whole(day.projects) },
          { label: "Sent to review", value: whole(day.submitted) },
          { label: "Reviewed", value: whole(day.reviews.total) },
          { label: "Journal entries", value: whole(day.entries) },
          { label: "Hours journaled", value: `${decimal(day.hours)} (${change(day.hours - o.dayBefore.hours, decimal)})` },
        ]}
      />

      <StatCards>
        <StatCard
          label="Projects"
          value={whole(o.projects)}
          note={`${plural(o.makers, "maker")}, ${whole(o.activeMakers)} journaled this week`}
        />
        <StatCard
          label="New projects a week"
          value={decimal(o.perWeek.average)}
          note={o.perWeek.best ? `Most in one week: ${whole(o.perWeek.best.count)}, from ${o.perWeek.best.label}` : undefined}
        />
        <StatCard
          label="Reviews in 7 days"
          value={whole(pulse.week.total)}
          note={`${change(pulse.week.total - pulse.priorWeek.total)} from the 7 days before`}
        />
        <StatCard
          label="Waiting for review"
          value={whole(q.waiting.length)}
          note={q.waiting.length ? `Half have waited ${span(q.medianWait)} or more` : "Nobody is waiting"}
        />
        <StatCard
          label="Approved reviews"
          value={percent(o.approvalRate)}
          note={o.approvalRate === null ? "No reviews yet" : `Out of ${plural(scope.reviews.length, "review")}`}
        />
        <StatCard label="Hours logged" value={hours(o.hours)} note={`${hours(o.approvedHours)} approved so far`} />
        <StatCard
          label="Hours cut in review"
          value={hours(o.cuts.hours)}
          note={o.cuts.rate === null ? "Nothing approved yet" : `${percent(o.cuts.rate)} of what was sent in`}
        />
        <StatCard label="Paid out" value={formatUSD(o.grantCents)} note={`In grants, and ${whole(o.fuel)} fuel`} />
      </StatCards>

      <Panel
        title={showHours ? "Hours journaled" : "New projects, submissions and approvals"}
        note={showHours ? "Without Hackatime, which only gives a total." : undefined}
        aside={
          <div className="flex flex-wrap gap-3">
            <Choices
              label="What to show"
              items={[
                { label: "Projects", href: href({ show: undefined }), current: !showHours },
                { label: "Hours", href: href({ show: "hours" }), current: showHours },
              ]}
            />
            <RangePicker href={href} current={range} />
          </div>
        }
      >
        {showHours ? (
          <ColumnChart
            title="Hours journaled over time"
            series={[
              { label: "Design", color: COLOR.blue },
              { label: "Build", color: COLOR.orange },
            ]}
            columns={buckets.map((b) => ({ label: b.label, values: [b.designHours, b.buildHours] }))}
            format={(n) => hours(n)}
          />
        ) : (
          <ColumnChart
            title="New projects, submissions and approvals over time"
            grouped
            series={[
              { label: "Started", color: COLOR.blue },
              { label: "Sent to review", color: COLOR.orange },
              { label: "Approved", color: COLOR.teal },
            ]}
            columns={buckets.map((b) => ({ label: b.label, values: [b.created, b.submitted, b.approved] }))}
          />
        )}
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Where projects are" note={`All ${plural(o.projects, "project")} by stage.`}>
          <BarList
            rows={o.funnel.map((f) => ({
              key: f.status,
              label: f.label,
              count: f.count,
              note: percent(o.projects ? f.count / o.projects : null),
            }))}
          />
        </Panel>
        <Panel title="At a glance">
          <MiniStats
            items={[
              { label: "No hours yet", value: whole(o.noHours), note: percent(o.projects ? o.noHours / o.projects : null) },
              { label: "Median hours a project", value: hours(o.medianHours) },
              { label: "Journal entries a project", value: decimal(o.entriesEach) },
              { label: "Got a grant", value: percent(o.fundedRate), note: "Of all projects" },
              { label: "Flew", value: percent(o.airborneRate), note: "Of funded projects" },
              {
                label: "Typical review wait",
                value: span(q.turnaround.median),
                note: q.turnaround.count ? `From ${plural(q.turnaround.count, "review")}` : "No reviews yet",
              },
              {
                label: "Queue cleared in",
                value: q.clears === null ? NONE : `~${span(q.clears)}`,
                note: q.pace ? `At ${decimal(q.pace.perDay)} reviews a day` : "Needs 5 reviews in 30 days",
              },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
