import type { Metadata } from "next";
import Link from "next/link";
import { td, th, theadRow } from "@/components/admin/AdminUI";
import { AnalyticsPage, Choices, RangePicker, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { BarList, COLOR, ColumnChart, Panel } from "@/components/analytics/Charts";
import { MakerLink, MiniStats, ProjectLink, ReviewerLink, StatCard, StatCards } from "@/components/analytics/Stats";
import { NONE, change, decimal, hours, percent, plural, span, whole } from "@/components/analytics/format";
import { SubmissionPill, TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import type { Params } from "@/lib/analytics/filters";
import { ratio } from "@/lib/analytics/math";
import {
  insights,
  lifecycle,
  queue,
  reviewPulse,
  reviewTrend,
  submissionTrend,
  waitOf,
  type Outcomes,
  type Pulse,
} from "@/lib/analytics/queue";
import { parseRange } from "@/lib/analytics/time";
import type { ReviewRow } from "@/lib/analytics/types";
import { reviewHref } from "@/lib/reviews";

export const metadata: Metadata = { title: "Reviews and queue · Analytics · Admin · Throttle" };

const SHOWN = 25;
const KIND = { design: "Design", flight: "Build" } satisfies Record<ReviewRow["kind"], string>;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const TREND = {
  up: "More reviews this week than the week before",
  down: "Fewer reviews this week than the week before",
  steady: "About as many reviews this week as the week before",
};
const num = cx(td, "text-right font-mono tabular-nums whitespace-nowrap");
const numHead = cx(th, "text-right");

export default function ReviewsAndQueuePage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="queue" searchParams={searchParams} own={["range", "trend", "sort", "all"]}>
      {(context) => <ReviewsAndQueue {...context} />}
    </AnalyticsPage>
  );
}

function ReviewsAndQueue(context: AnalyticsContext) {
  const { scope } = context;
  const pulse = reviewPulse(scope);

  return (
    <>
      <StatCards>
        <StatCard label="Reviews in the last 24 h" value={whole(pulse.day.total)} note={compared(pulse.day, pulse.priorDay, "24 h")} />
        <StatCard label="Reviews in 7 days" value={whole(pulse.week.total)} note={compared(pulse.week, pulse.priorWeek, "7 days")} />
        <StatCard
          label="Approval rate over 7 days"
          value={percent(ratio(pulse.week.approved, pulse.week.total))}
          note={`${plural(pulse.month.total, "review")} in 30 days`}
        />
        <StatCard
          label="Queue flow over 7 days"
          value={pulse.flow === 0 ? "0" : change(pulse.flow)}
          note={`${pulse.flow > 0 ? "Grew: " : pulse.flow < 0 ? "Shrank: " : ""}${whole(pulse.submittedWeek)} sent in, ${whole(pulse.week.total)} reviewed`}
        />
      </StatCards>

      <Trend {...context} pulse={pulse} />

      <WaitingNow {...context} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <HowLong {...context} />
        <LatestDecisions {...context} />
      </div>

      <WhatReviewsSay {...context} />
      <Trails {...context} />
    </>
  );
}

function compared(now: Outcomes, before: Outcomes, period: string): string {
  return `${whole(now.approved)} approved, ${whole(now.returned)} sent back, ${whole(now.rejected)} rejected. ${change(now.total - before.total)} from the ${period} before`;
}

function Trend({ scope, param, href, pulse }: AnalyticsContext & { pulse: Pulse }) {
  const range = parseRange(param("range"));
  const submitted = param("trend") === "submissions";
  const note = [
    pulse.trend ? TREND[pulse.trend] : "Nothing to compare this week with yet",
    pulse.baseline !== null && `The 4 weeks before this one averaged ${decimal(pulse.baseline)} reviews a week`,
    pulse.busiestDay &&
      `${WEEKDAYS[pulse.busiestDay.weekday]} is the busiest weekday, with ${plural(pulse.busiestDay.count, "review")} in 30 days`,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <Panel
      title={submitted ? "Submissions over time" : "Reviews over time"}
      note={`${note}.`}
      aside={
        <div className="flex flex-wrap gap-3">
          <Choices
            label="What to show"
            items={[
              { label: "Reviews", href: href({ trend: undefined }), current: !submitted },
              { label: "Submissions", href: href({ trend: "submissions" }), current: submitted },
            ]}
          />
          <RangePicker href={href} current={range} />
        </div>
      }
    >
      {submitted ? (
        <ColumnChart
          title="Submissions over time"
          series={[
            { label: "First Design Review", color: COLOR.blue },
            { label: "First Build Review", color: COLOR.orange },
            { label: "Sent in again", color: COLOR.teal },
          ]}
          columns={submissionTrend(scope, range).map((b) => ({ label: b.label, values: [b.design, b.build, b.again] }))}
          empty="No submissions yet"
        />
      ) : (
        <ColumnChart
          title="Reviews over time"
          series={[
            { label: "Approved", color: COLOR.approved },
            { label: "Sent back", color: COLOR.returned },
            { label: "Rejected", color: COLOR.rejected },
          ]}
          columns={reviewTrend(scope, range).map((b) => ({ label: b.label, values: [b.approved, b.returned, b.rejected] }))}
          empty="No reviews yet"
        />
      )}
    </Panel>
  );
}

function WaitingNow({ scope, param, href }: AnalyticsContext) {
  const q = queue(scope);
  const bySkipped = param("sort") === "skipped";
  const sorted = bySkipped ? q.waiting.toSorted((a, b) => b.skippedBy - a.skippedBy) : q.waiting;
  const rows = param("all") === "1" ? sorted : sorted.slice(0, SHOWN);

  return (
    <Panel
      flush
      title="Waiting now"
      note="Skipped by counts newer submissions for the same kind of review that were reviewed first. Estimates of time left need 5 reviews in 30 days."
    >
      <div className="space-y-4 px-5">
        <MiniStats
          items={[
            { label: "In the queue", value: whole(q.waiting.length) },
            { label: "Average wait", value: span(q.averageWait) },
            { label: "Median wait", value: span(q.medianWait) },
            { label: "Longest wait", value: span(q.oldest) },
            { label: "Skipped", value: whole(q.skipped) },
            { label: "Whole queue cleared in", value: q.clears ? `~${span(q.clears)}` : NONE },
          ]}
        />
        <div className="w-fit">
          <Choices
            label="Sort the queue"
            items={[
              { label: "Longest wait", href: href({ sort: undefined }), current: !bySkipped },
              { label: "Most skipped", href: href({ sort: "skipped" }), current: bySkipped },
            ]}
          />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 pt-6 pb-2 text-center text-sm text-hc-muted">Nobody is waiting</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Submissions waiting for review</caption>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>Project</th>
                <th scope="col" className={th}>Review</th>
                <th scope="col" className={th}>Tier</th>
                <th scope="col" className={numHead}>Hours</th>
                <th scope="col" className={numHead}>Waited</th>
                <th scope="col" className={numHead}>Time left</th>
                <th scope="col" className={numHead}>Skipped by</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((w) => (
                <tr key={w.submission.id}>
                  <th scope="row" className={cx(td, "text-left font-normal")}>
                    <div className="flex max-w-72 flex-col">
                      <ProjectLink project={w.project} />
                      <MakerLink maker={w.maker} className="text-hc-muted" />
                      <Link
                        href={reviewHref(w.project.id, w.submission.id)}
                        aria-label={`Review ${w.project.title}`}
                        className="w-fit text-xs underline underline-offset-2"
                      >
                        Review
                      </Link>
                    </div>
                  </th>
                  <td className={cx(td, "whitespace-nowrap")}>
                    {KIND[w.submission.kind]}
                    {w.attempt > 1 && <span className="block text-xs text-hc-muted">try {w.attempt}</span>}
                  </td>
                  <td className={td}>
                    <TierPill tier={w.project.tier} />
                  </td>
                  <td className={num}>{hours(w.hours)}</td>
                  <td className={num}>{span(w.waited)}</td>
                  <td className={num}>{w.left === null ? NONE : `~${span(w.left)}`}</td>
                  <td className={num}>{whole(w.skippedBy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length < sorted.length && (
        <p className="px-5 pt-4 text-sm">
          <Link href={href({ all: "1" })} scroll={false} className="underline underline-offset-2">
            Show all {whole(sorted.length)}
          </Link>
        </p>
      )}
    </Panel>
  );
}

function HowLong({ scope }: AnalyticsContext) {
  const life = lifecycle(scope);

  return (
    <Panel flush title="How long things take">
      {life.steps.every((s) => s.count === 0) ? (
        <p className="px-5 text-center text-sm text-hc-muted">Nothing to time yet</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Time taken by each step</caption>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>Step</th>
                <th scope="col" className={numHead}>Median</th>
                <th scope="col" className={numHead}>Average</th>
                <th scope="col" className={numHead}>Projects</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {life.steps.map((s) => (
                <tr key={s.label}>
                  <th scope="row" className={cx(td, "text-left font-normal")}>{s.label}</th>
                  <td className={num}>{span(s.median)}</td>
                  <td className={num}>{span(s.average)}</td>
                  <td className={num}>{whole(s.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 space-y-3 px-5">
        <h3 className="text-sm font-medium">From starting to airborne</h3>
        <BarList rows={life.toAirborne} empty="No project is airborne yet" />
      </div>
    </Panel>
  );
}

function LatestDecisions({ scope }: AnalyticsContext) {
  const { latest } = lifecycle(scope);

  return (
    <Panel flush title="Latest decisions">
      {latest.length === 0 ? (
        <p className="px-5 text-center text-sm text-hc-muted">No reviews yet</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Latest decisions</caption>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>Project</th>
                <th scope="col" className={th}>Result</th>
                <th scope="col" className={th}>Review</th>
                <th scope="col" className={th}>Reviewer</th>
                <th scope="col" className={numHead}>Waited</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {latest.map(({ review, project, reviewer }) => (
                <tr key={review.id}>
                  <th scope="row" className={cx(td, "text-left font-normal")}>
                    <div className="flex max-w-48">
                      <ProjectLink project={project} />
                    </div>
                  </th>
                  <td className={td}>
                    <SubmissionPill status={review.result} />
                  </td>
                  <td className={td}>{KIND[review.kind]}</td>
                  <td className={td}>
                    <div className="flex max-w-40">
                      <ReviewerLink reviewer={reviewer} />
                    </div>
                  </td>
                  <td className={num}>{span(waitOf(review))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function WhatReviewsSay({ scope }: AnalyticsContext) {
  const s = insights(scope);

  return (
    <Panel flush title="What reviews say">
      <div className="px-5">
        <MiniStats
          items={[
            { label: "Reviews", value: whole(s.outcomes.total) },
            {
              label: "Approved first time",
              value: percent(ratio(s.firstTry.part, s.firstTry.whole)),
              note: s.firstTry.whole ? `${whole(s.firstTry.part)} of ${whole(s.firstTry.whole)}` : undefined,
            },
            {
              label: "Needed two or more reviews",
              value: percent(ratio(s.multiPass.part, s.multiPass.whole)),
              note: s.multiPass.whole ? `${whole(s.multiPass.part)} of ${whole(s.multiPass.whole)}` : undefined,
            },
            { label: "Average reviews to get approved", value: decimal(s.passesToApproval) },
          ]}
        />
      </div>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-3 px-5">
          <h3 className="text-sm font-medium">What gets sent back</h3>
          <p className="text-sm text-hc-muted">
            From the words in feedback on reviews that were sent back or rejected. One review can be about several things.
          </p>
          <BarList
            rows={s.themes.map((t) => ({ key: t.label, ...t }))}
            empty={s.themed ? "No theme found in the feedback" : "No feedback yet"}
          />
        </div>
        <div className="min-w-0">
          <h3 className="px-5 text-sm font-medium">Reviewers</h3>
          {s.reviewers.length === 0 ? (
            <p className="px-5 pt-4 text-center text-sm text-hc-muted">No reviews yet</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">What each reviewer decided</caption>
                <thead>
                  <tr className={theadRow}>
                    <th scope="col" className={th}>Reviewer</th>
                    <th scope="col" className={numHead}>Reviews</th>
                    <th scope="col" className={numHead}>Approved / sent back / rejected</th>
                    <th scope="col" className={numHead}>Approval rate</th>
                    <th scope="col" className={numHead}>Cut hours in</th>
                    <th scope="col" className={numHead}>Median wait</th>
                    <th scope="col" className={th}>Mostly about</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {s.reviewers.map((r, i) => (
                    <tr key={r.reviewer?.id ?? i}>
                      <th scope="row" className={cx(td, "text-left font-normal")}>
                        <div className="flex max-w-40">
                          <ReviewerLink reviewer={r.reviewer} />
                        </div>
                      </th>
                      <td className={num}>{whole(r.outcomes.total)}</td>
                      <td className={num}>
                        {whole(r.outcomes.approved)} / {whole(r.outcomes.returned)} / {whole(r.outcomes.rejected)}
                      </td>
                      <td className={num}>{percent(ratio(r.outcomes.approved, r.outcomes.total))}</td>
                      <td className={num}>{whole(r.cuts)}</td>
                      <td className={num}>{span(r.medianWait)}</td>
                      <td className={cx(td, "whitespace-nowrap")}>{r.topTheme ?? NONE}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

function Trails({ scope }: AnalyticsContext) {
  const { trails } = insights(scope);

  return (
    <Panel
      flush
      title="Projects with more than one review"
      note={
        trails.length > 0
          ? `${whole(trails.length)} in total, counting Design and Build Reviews separately.${trails.length > SHOWN ? ` Showing the ${SHOWN} with the most reviews.` : ""}`
          : undefined
      }
    >
      {trails.length === 0 ? (
        <p className="px-5 text-center text-sm text-hc-muted">No project has had a second review yet</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Results of each review, oldest first</caption>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>Project</th>
                <th scope="col" className={th}>Maker</th>
                <th scope="col" className={th}>Review</th>
                <th scope="col" className={th}>Results in order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {trails.slice(0, SHOWN).map((t) => (
                <tr key={`${t.project.id} ${t.kind}`}>
                  <th scope="row" className={cx(td, "text-left font-normal")}>
                    <div className="flex max-w-56">
                      <ProjectLink project={t.project} />
                    </div>
                  </th>
                  <td className={td}>
                    <div className="flex max-w-40">
                      <MakerLink maker={t.maker} />
                    </div>
                  </td>
                  <td className={td}>{KIND[t.kind]}</td>
                  <td className={td}>
                    <div className="flex min-w-48 flex-wrap gap-1">
                      {t.results.map((result, i) => (
                        <SubmissionPill key={i} status={result} />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
