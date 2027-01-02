import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/AdminUI";
import { AnalyticsPage, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { BarList, COLOR, Panel } from "@/components/analytics/Charts";
import { MakerLink, ProjectLink, StatCard, StatCards } from "@/components/analytics/Stats";
import { decimal, hours, percent, plural, span, whole } from "@/components/analytics/format";
import { cx } from "@/components/ui/cx";
import type { Params, Scope } from "@/lib/analytics/filters";
import { entryLengths, journalHabits, journalHeatmap, silentDrafts, type Heatmap } from "@/lib/analytics/journal";
import { loadPreviews } from "@/lib/analytics/load";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Journal habits · Analytics · Admin · Throttle" };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const entryCount = (n: number) => plural(n, "entry", "entries");

export default function JournalHabitsPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="journal" searchParams={searchParams}>
      {(context) => <JournalHabits {...context} />}
    </AnalyticsPage>
  );
}

function JournalHabits({ scope }: AnalyticsContext) {
  const h = journalHabits(scope);
  const heat = journalHeatmap(scope);
  const none = "No journal entries yet";

  return (
    <>
      <StatCards>
        <StatCard label="Journal entries" value={whole(h.entries)} note={`Across ${plural(h.projects, "project")}`} />
        <StatCard
          label="Entries a project"
          value={decimal(h.perProject.average)}
          note={
            h.entries
              ? `Median ${decimal(h.perProject.median)}, and the top 10% have ${decimal(h.perProject.p90)} or more`
              : none
          }
        />
        <StatCard
          label="Typical entry length"
          value={hours(h.hours.median)}
          note={h.entries ? `Average ${hours(h.hours.average)}` : none}
        />
        <StatCard
          label="Typical gap between entries"
          value={span(h.gap.median)}
          note={h.gap.average === null ? "Needs two entries on one project" : `Average ${span(h.gap.average)}`}
        />
        <StatCard
          label="Typical entry in words"
          value={decimal(h.words.median, 0)}
          note={h.entries ? `Average ${decimal(h.words.average, 0)}` : none}
        />
        <StatCard
          label="Entries with a Lapse"
          value={percent(h.withLapse)}
          note={h.entries ? `${decimal(h.photosEach)} ${h.photosEach === 1 ? "photo" : "photos"} per entry` : none}
        />
      </StatCards>

      <Panel
        title="When people journal"
        note={
          heat.busiest
            ? `By weekday and hour, in UTC. The busiest hour is ${DAYS[heat.busiest.weekday]} ${clock(heat.busiest.hour)}, with ${entryCount(heat.max)}.`
            : "By weekday and hour, in UTC."
        }
      >
        {heat.max === 0 ? <p className="py-6 text-center text-sm text-hc-muted">{none}</p> : <HeatTable heat={heat} />}
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="How long entries are">
          <BarList rows={entryLengths(scope)} empty={none} />
        </Panel>
        <Panel
          title="Drafts with no hours"
          note="By how long ago they were started. These people may need a nudge."
        >
          <BarList rows={silentDrafts(scope)} empty="No drafts without hours" />
        </Panel>
      </div>

      <Panel title="Latest journal entries" flush>
        <Suspense fallback={<TableSkeleton />}>
          <Latest scope={scope} />
        </Suspense>
      </Panel>
    </>
  );
}

function HeatTable({ heat }: { heat: Heatmap }) {
  return (
    // The top padding is room for the tooltips of the first row, which the scroll wrapper would cut off.
    <div className="overflow-x-auto pt-6">
      <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-0.5 text-xs text-hc-muted">
        <caption className="sr-only">Journal entries by weekday and hour, in UTC</caption>
        <thead>
          <tr>
            <td className="w-10" />
            {Array.from({ length: 24 }, (_, hour) => (
              <th key={hour} scope="col" className="relative h-5 text-left font-normal whitespace-nowrap">
                <span className={cx(hour % 3 !== 0 && "sr-only")}>{clock(hour)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heat.cells.map((row, day) => (
            <tr key={DAYS[day]}>
              <th scope="row" className="text-left font-normal">{DAYS[day]}</th>
              {row.map((count, hour) => (
                <td key={hour} className="group relative h-7 p-0">
                  <span
                    aria-hidden
                    className={cx("block h-full rounded-sm", count === 0 && "bg-mist")}
                    style={count > 0 ? { backgroundColor: COLOR.blue, opacity: 0.2 + (0.8 * count) / heat.max } : undefined}
                  />
                  <span className="sr-only">{count}</span>
                  <span
                    aria-hidden
                    className={cx(
                      "pointer-events-none absolute bottom-full z-20 mb-1 hidden rounded-lg border border-line bg-mist px-3 py-2 text-hc-dark whitespace-nowrap shadow-lg group-hover:block",
                      hour < 6 ? "left-0" : hour > 17 ? "right-0" : "left-1/2 -translate-x-1/2",
                    )}
                  >
                    {DAYS[day]} {clock(hour)}, {entryCount(count)}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Latest({ scope }: { scope: Scope }) {
  const latest = scope.entries.slice(-30).reverse();
  if (latest.length === 0) return <p className="px-5 py-6 text-center text-sm text-hc-muted">No journal entries yet</p>;
  const previews = await loadPreviews(latest.map((e) => e.id));

  return (
    <ul className="divide-y divide-line">
      {latest.map((e) => {
        const project = scope.project.get(e.projectId);
        return (
          <li key={e.id} className="space-y-1.5 px-5 py-3 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {project && <ProjectLink project={project} className="max-w-64" />}
              <MakerLink maker={scope.maker.get(e.authorId) ?? null} className="max-w-48" />
              <span className="font-mono tabular-nums">{hours(e.minutes / 60)}</span>
              <span className="text-hc-muted">{formatDateTime(new Date(e.createdAt))} UTC</span>
            </div>
            <p className="line-clamp-3 break-words text-hc-muted">{previews.get(e.id)}</p>
          </li>
        );
      })}
    </ul>
  );
}
