import type { Metadata } from "next";
import Link from "next/link";
import { Pager, td, th, theadRow } from "@/components/admin/AdminUI";
import { AnalyticsPage, Choices, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { COLOR, LineChart, Panel } from "@/components/analytics/Charts";
import { MiniStats, ProjectLink } from "@/components/analytics/Stats";
import { change, decimal, hours, span, whole } from "@/components/analytics/format";
import { buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import {
  CHANGE_KINDS,
  busiestProjects,
  changeFeed,
  parseChangeKind,
  parseDay,
  queueDepth,
  report,
  reportDays,
} from "@/lib/analytics/changes";
import type { Params } from "@/lib/analytics/filters";
import { DAY_MS } from "@/lib/analytics/math";
import { shortDay } from "@/lib/analytics/time";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Changes · Analytics · Admin · Throttle" };

const PAGE_SIZE = 50;

export default function AnalyticsChangesPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="changes" searchParams={searchParams} own={["day", "kind", "page"]}>
      {(context) => <Changes {...context} />}
    </AnalyticsPage>
  );
}

function Changes(context: AnalyticsContext) {
  return (
    <>
      <QueueLength {...context} />
      <OneDay {...context} />
      <Feed {...context} />
    </>
  );
}

function QueueLength({ scope }: AnalyticsContext) {
  const points = queueDepth(scope);
  const first = points[0];
  const moved = points.length > 1 ? points[points.length - 1].total - first.total : null;
  const trend =
    moved === null
      ? ""
      : moved === 0
        ? `. The same now as on ${shortDay(first.at)}`
        : `. ${moved > 0 ? "Up" : "Down"} ${whole(Math.abs(moved))} since ${shortDay(first.at)}`;

  return (
    <Panel title="How long the queue was" note={`At the end of each day in UTC${trend}.`}>
      <LineChart
        title="Submissions waiting for review over time"
        series={[
          { label: "Waiting", color: COLOR.blue },
          { label: "Design Review", color: COLOR.orange },
          { label: "Build Review", color: COLOR.teal },
        ]}
        columns={points.map((p) => ({ label: shortDay(p.at), values: [p.total, p.design, p.build] }))}
        empty="Nothing has been sent to review yet"
      />
    </Panel>
  );
}

function OneDay({ scope, param, href }: AnalyticsContext) {
  const days = reportDays(scope);
  const day = parseDay(scope, param("day"));
  const at = days.indexOf(day);
  const start = Date.parse(`${day}T00:00:00Z`);
  const now = report(scope, start, start + DAY_MS);
  const before = report(scope, start - DAY_MS, start);
  const busiest = busiestProjects(scope, start);
  const versus = (n: number, format?: (n: number) => string) => `${change(n, format)} from the day before`;

  return (
    <Panel title="One day" note="Days are in UTC." aside={<DayPicker href={href} start={start} previous={days[at + 1]} next={days[at - 1]} />}>
      <MiniStats
        items={[
          { label: "New projects", value: whole(now.projects), note: versus(now.projects - before.projects) },
          { label: "Sent to review", value: whole(now.submitted), note: versus(now.submitted - before.submitted) },
          {
            label: "Reviews",
            value: whole(now.reviews.total),
            note: `${whole(now.reviews.approved)} approved, ${whole(now.reviews.returned)} sent back, ${whole(now.reviews.rejected)} rejected. ${versus(now.reviews.total - before.reviews.total)}`,
          },
          { label: "Journal entries", value: whole(now.entries), note: versus(now.entries - before.entries) },
          {
            label: "Hours journaled",
            value: hours(now.hours),
            note: versus(Math.round((now.hours - before.hours) * 10) / 10, decimal),
          },
          {
            label: "Grants approved",
            value: formatUSD(now.grantCents),
            note: versus(now.grantCents - before.grantCents, formatUSD),
          },
          { label: "Fuel paid", value: whole(now.fuel), note: versus(now.fuel - before.fuel) },
          { label: "Took off", value: whole(now.airborne), note: versus(now.airborne - before.airborne) },
        ]}
      />
      <h3 className="mt-6 text-sm font-medium">Most journaled that day</h3>
      {busiest.length === 0 ? (
        <p className="py-6 text-center text-sm text-hc-muted">Nothing journaled that day</p>
      ) : (
        <ul className="mt-2 divide-y divide-line text-sm">
          {busiest.map((b) => (
            <li key={b.project.id} className="flex items-baseline justify-between gap-3 py-2">
              <ProjectLink project={b.project} />
              <span className="shrink-0 font-mono tabular-nums">{hours(b.hours)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function DayPicker({
  href,
  start,
  previous,
  next,
}: {
  href: AnalyticsContext["href"];
  start: number;
  previous: string | undefined;
  next: string | undefined;
}) {
  const arrow = buttonClass({ variant: "secondary", size: "sm", className: "px-2" });
  const link = (day: string | undefined, label: string, icon: "chevron-left" | "chevron-right") =>
    day ? (
      <Link href={href({ day, page: undefined })} scroll={false} aria-label={label} className={arrow}>
        <Icon name={icon} />
      </Link>
    ) : (
      <span aria-disabled="true" className={arrow}>
        <Icon name={icon} />
      </span>
    );
  return (
    <div className="flex items-center gap-2 text-sm">
      {link(previous, "Previous day", "chevron-left")}
      <span className="font-medium">{formatDate(new Date(start))}</span>
      {link(next, "Next day", "chevron-right")}
    </div>
  );
}

function Feed({ scope, param, href }: AnalyticsContext) {
  const kind = parseChangeKind(param("kind"));
  const changes = changeFeed(scope, kind);
  const pageCount = Math.max(1, Math.ceil(changes.length / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(param("page"))) || 1));
  const rows = changes.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <Panel
      flush
      title="Everything that happened"
      aside={
        <Choices
          label="Kind of change"
          items={CHANGE_KINDS.map((k) => ({
            label: k.label,
            href: href({ kind: k.key === "all" ? undefined : k.key, page: undefined }),
            current: k.key === kind,
          }))}
        />
      }
    >
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-hc-muted">Nothing here yet</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-sm">
              <thead>
                <tr className={theadRow}>
                  <th scope="col" className={th}>When (UTC)</th>
                  <th scope="col" className={th}>Project</th>
                  <th scope="col" className={th}>What</th>
                  <th scope="col" className={th}>Tier</th>
                  <th scope="col" className={cx(th, "text-right")}>Waited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className={cx(td, "font-mono text-xs whitespace-nowrap text-hc-muted tabular-nums")}>
                      <time dateTime={new Date(c.at).toISOString()}>{formatDateTime(new Date(c.at))}</time>
                    </td>
                    <td className={cx(td, "max-w-64")}>
                      <ProjectLink project={c.project} className="block" />
                    </td>
                    <td className={cx(td, "whitespace-nowrap")}>{c.text}</td>
                    <td className={td}>
                      <TierPill tier={c.project.tier} />
                    </td>
                    <td className={cx(td, "text-right font-mono whitespace-nowrap tabular-nums")}>{span(c.waited)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line px-5 pt-4">
            <Pager
              page={page}
              pageCount={pageCount}
              total={changes.length}
              noun={changes.length === 1 ? "change" : "changes"}
              hrefFor={(n) => href({ page: String(n) })}
            />
          </div>
        </>
      )}
    </Panel>
  );
}
