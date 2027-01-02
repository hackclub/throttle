import type { Metadata } from "next";
import Link from "next/link";
import { BannedPill, td, th, theadRow } from "@/components/admin/AdminUI";
import { AnalyticsPage, Choices, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { BarList, Panel } from "@/components/analytics/Charts";
import { MakerLink, StatCard, StatCards } from "@/components/analytics/Stats";
import { NONE, decimal, hours, percent, plural, whole } from "@/components/analytics/format";
import { Avatar } from "@/components/ui/Avatar";
import { cx } from "@/components/ui/cx";
import type { Params } from "@/lib/analytics/filters";
import {
  MAKER_SORTS,
  makerStats,
  parseMakerSort,
  sortMakers,
  type MakerGroup,
  type MakerRow,
  type ResolutionStatus,
} from "@/lib/analytics/makers";
import { ratio } from "@/lib/analytics/math";
import { formatDate } from "@/lib/format";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Makers · Analytics · Admin · Throttle" };

export default function AnalyticsMakersPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="makers" searchParams={searchParams} own={["sort", "all"]}>
      {(context) => <Makers {...context} />}
    </AnalyticsPage>
  );
}

const TOP = 25;
const number = cx(td, "text-right font-mono whitespace-nowrap tabular-nums");
const heading = cx(th, "text-right");
const empty = "py-6 text-center text-sm text-hc-muted";

const STATE: Record<ResolutionStatus["state"], string> = {
  kept: "Kept",
  possible: "Still possible",
  missed: "Missed",
};

function Groups({ groups }: { groups: MakerGroup[] }) {
  if (groups.every((g) => g.makers === 0)) return <p className={empty}>No makers yet</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>Group</th>
            <th scope="col" className={heading}>Makers</th>
            <th scope="col" className={heading}>Active this week</th>
            <th scope="col" className={heading}>Projects</th>
            <th scope="col" className={heading}>Hours</th>
            <th scope="col" className={heading}>Hours each</th>
            <th scope="col" className={heading}>Approval rate</th>
            <th scope="col" className={heading}>Airborne</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {groups.map((g) => (
            <tr key={g.key}>
              <th scope="row" className={cx(td, "text-left font-medium whitespace-nowrap")}>{g.label}</th>
              <td className={number}>{whole(g.makers)}</td>
              <td className={number}>
                {whole(g.active)} <span className="text-hc-muted">({percent(ratio(g.active, g.makers))})</span>
              </td>
              <td className={number}>{whole(g.projects)}</td>
              <td className={number}>{hours(g.hours)}</td>
              <td className={number}>{hours(ratio(g.hours, g.makers))}</td>
              <td className={number}>{percent(g.approvalRate)}</td>
              <td className={number}>{whole(g.airborne)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TopMakers({ rows }: { rows: MakerRow[] }) {
  if (rows.length === 0) return <p className={empty}>No makers yet</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={heading}>Rank</th>
            <th scope="col" className={th}>Maker</th>
            <th scope="col" className={heading}>Projects</th>
            <th scope="col" className={heading}>Funded</th>
            <th scope="col" className={heading}>Airborne</th>
            <th scope="col" className={heading}>Hours</th>
            <th scope="col" className={heading}>Hours cut</th>
            <th scope="col" className={heading}>Fuel</th>
            <th scope="col" className={heading}>Grants</th>
            <th scope="col" className={heading}>Streak</th>
            <th scope="col" className={heading}>Last journaled</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={r.maker.id}>
              <td className={number}>{i + 1}</td>
              <th scope="row" className={cx(td, "text-left font-normal")}>
                <div className="flex items-center gap-2">
                  <Avatar name={r.maker.name} url={r.maker.avatarUrl} className="size-6 text-xs" />
                  <span className="flex max-w-40 min-w-0">
                    <MakerLink maker={r.maker} />
                  </span>
                  {r.maker.banned && <BannedPill />}
                </div>
              </th>
              <td className={number}>{whole(r.projects)}</td>
              <td className={number}>{whole(r.funded)}</td>
              <td className={number}>{whole(r.airborne)}</td>
              <td className={number}>{hours(r.hours)}</td>
              <td className={number}>
                {hours(r.cuts.hours)} <span className="text-hc-muted">({percent(r.cuts.rate)})</span>
              </td>
              <td className={number}>{whole(r.fuel)}</td>
              <td className={number}>{formatUSD(r.grantCents)}</td>
              <td className={number}>{plural(r.streak, "day")}</td>
              <td className={number}>{r.lastEntry === null ? NONE : formatDate(new Date(r.lastEntry))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Resolutions({ list }: { list: ResolutionStatus[] }) {
  if (list.length === 0) return <p className={empty}>No resolutions yet</p>;
  const count = (state: ResolutionStatus["state"]) => whole(list.filter((r) => r.state === state).length);
  return (
    <div className="space-y-4 text-sm">
      <p className="text-hc-muted">
        {whole(list.length)} made, {count("kept")} kept, {count("possible")} still possible, {count("missed")} missed
      </p>
      <ul className="space-y-3">
        {list.slice(0, 15).map((r) => (
          <li key={r.maker.id}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0">
                <MakerLink maker={r.maker} />
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-mono">{whole(r.doneDays)} / {whole(r.goalDays)}</span> days
                <span className="ml-2 inline-block min-w-24 text-right text-hc-muted">{STATE[r.state]}</span>
              </span>
            </div>
            <div aria-hidden className="mt-1.5 h-1 rounded-full bg-mist">
              <div
                className="h-full rounded-full bg-hc-muted"
                style={{ width: `${Math.min(100, 100 * (ratio(r.doneDays, r.goalDays) ?? 0))}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Makers({ scope, param, href }: AnalyticsContext) {
  const m = makerStats(scope);
  const sort = parseMakerSort(param("sort"));
  const everyone = param("all") === "1";
  const sorted = sortMakers(m.rows, sort);
  const shown = everyone ? sorted : sorted.slice(0, TOP);
  const makers = m.rows.length;

  return (
    <>
      <StatCards>
        <StatCard
          label="Makers"
          value={whole(makers)}
          note={m.projectsEach === null ? "No projects yet" : `${decimal(m.projectsEach)} projects each on average`}
        />
        <StatCard
          label="With two or more projects"
          value={percent(ratio(m.twoPlus, makers))}
          note={`${whole(m.threePlus)} with three or more`}
        />
        <StatCard
          label="Active this week"
          value={whole(m.active)}
          note={`${percent(ratio(m.active, makers))} of makers journaled in the last 7 days`}
        />
        <StatCard
          label="How uneven hours are"
          value={decimal(m.hoursGini, 2)}
          note="0 means everyone logged the same, 1 means one person logged it all"
        />
      </StatCards>

      <Panel
        title="New and existing Hack Clubbers"
        note="New means they weren't ID-verified with Hack Club when they first signed in."
        flush
      >
        <Groups groups={m.groups} />
      </Panel>

      <Panel
        title="Top makers"
        aside={
          <Choices
            label="Sort by"
            items={MAKER_SORTS.map((s) => ({ label: s.label, href: href({ sort: s.key }), current: s.key === sort }))}
          />
        }
        flush
      >
        <TopMakers rows={shown} />
        {shown.length < sorted.length && (
          <p className="border-t border-line px-5 pt-4 text-sm">
            <Link href={href({ all: "1" })} scroll={false} className="text-hc-muted hover:text-hc-dark hover:underline">
              Show all {plural(sorted.length, "maker")}
            </Link>
          </p>
        )}
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel
          title="Current streaks"
          note="A day counts once an hour is journaled. Streaks count all of someone's entries, whatever the filters say."
        >
          <BarList rows={m.streaks} empty="No makers yet" />
        </Panel>
        <Panel title="New Year's resolutions">
          <Resolutions list={m.resolutions} />
        </Panel>
      </div>
    </>
  );
}
