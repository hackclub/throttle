import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilterTabs, PageTitle, panel, td, th, theadRow } from "@/components/admin/AdminUI";
import { OutcomeBar, ShareChart } from "@/components/admin/StatsCharts";
import { StatsTabs } from "@/components/admin/StatsTabs";
import { Stat } from "@/components/ui/Stat";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate, formatDuration } from "@/lib/format";
import { getMemberStats } from "@/lib/member-stats";
import { getProgramStats } from "@/lib/program-stats";
import { STATUS_LABEL } from "@/lib/status";
import { formatHoursExact, formatUSD, minutesToHours } from "@/lib/tiers";

export const metadata: Metadata = { title: "Stats · Admin · Throttle" };

type Props = { searchParams: Promise<{ days?: string | string[] }> };

export default function StatsPage(props: Props) {
  return (
    <Suspense fallback={<p role="status">Loading stats…</p>}>
      <Stats {...props} />
    </Suspense>
  );
}

const stageColors = [
  "#64748b", "#2563eb", "#d97706", "#0d9488", "#9333ea", "#ea580c", "#15803d", "#be123c",
];

const series = [
  { key: "visitors", label: "Visitors", color: "bg-hc-blue-dark" },
  { key: "authors", label: "Devlog authors", color: "bg-hc-red" },
  { key: "signups", label: "Signups", color: "bg-hc-purple" },
] as const;

function Metrics({ values }: { values: Record<string, number | string> }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
      {Object.entries(values).map(([label, value]) => (
        <Stat key={label} label={label} value={value.toLocaleString("en-US")} className="bg-white p-4" />
      ))}
    </div>
  );
}

async function Stats({ searchParams }: Props) {
  await requireAdmin();
  const days = (await searchParams).days === "30" ? 30 : 7;
  const [{ accounts, presence, daily, stages, work, decisions }, members] = await Promise.all([
    getProgramStats(days),
    getMemberStats(days),
  ]);
  const [newMembers, existingMembers, untracked] = members.groups;
  const trackedMembers = newMembers.members + existingMembers.members;
  const peak = Math.max(0, ...daily.flatMap((row) => series.map(({ key }) => row[key] ?? 0)));

  const design = decisions.find((row) => row.kind === "design");
  const flight = decisions.find((row) => row.kind === "flight");
  const hours = (minutes: number) => formatHoursExact(minutesToHours(minutes));

  return (
    <div className="space-y-6">
      <PageTitle title="Stats">
        <span className="text-sm text-hc-muted">Daily counts reset at midnight UTC</span>
      </PageTitle>
      <StatsTabs current="program" />
      <Metrics values={{
        "Connected accounts": accounts.total,
        "Online · last 5 min": presence.online,
        "Visitors today": daily[0].visitors ?? "—",
        "Devlog DAU today": daily[0].authors,
      }} />

      <section className={`${panel} space-y-3 p-5`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">New vs existing Hack Clubbers</h2>
          <Link href="/admin/stats/members" className="text-sm font-bold text-hc-blue-dark hover:underline">
            Full breakdown →
          </Link>
        </div>
        <Metrics values={{
          "New to Hack Club": newMembers.members,
          "Existing Hack Clubbers": existingMembers.members,
          "New share": trackedMembers ? `${Math.round((100 * newMembers.members) / trackedMembers)}%` : "—",
          "Not tracked": untracked.members,
        }} />
        <p className="text-sm text-hc-muted">
          New means they weren&apos;t ID-verified with Hack Club when they first signed in to Throttle. Not tracked
          covers accounts made before this was recorded.
        </p>
      </section>

      <FilterTabs label="Reporting period" items={([7, 30] as const).map((period) => ({
        label: `Last ${period} days`,
        href: `/admin/stats?days=${period}`,
        current: period === days,
      }))} />
      <section className={`${panel} space-y-4 p-5`}>
        <h2 className="text-lg font-bold">Daily activity</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {series.map(({ key, label, color }) => (
            <li key={key} className="flex items-center gap-2">
              <span className={`size-2.5 rounded-sm ${color}`} />{label}
            </li>
          ))}
        </ul>
        <div aria-hidden className="flex h-40 items-end gap-1 border-b border-line bg-mist px-1 pt-2">
          {daily.slice().reverse().map((row) => (
            <div key={row.day} className="flex h-full min-w-0 flex-1 items-end justify-center gap-px"
              title={[row.day, ...series.map(({ label, key }) => label + " " + (row[key] ?? "n/a"))].join(" · ")}>
              {series.map(({ key, color }) => (
                <div key={key} className={`w-1/3 max-w-5 rounded-t-sm ${color}`}
                  style={{ height: `${100 * (row[key] ?? 0) / (peak || 1)}%` }} />
              ))}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-hc-muted">
          <span>{formatDate(new Date(daily[days - 1].day))}</span>
          <span>Peak {peak}</span>
          <span>Today</span>
        </div>
        <p className="text-sm text-hc-muted">
          Online counts accounts with a visible workspace tab in the last five minutes. Visitors count unique accounts by day. Devlog DAU counts each author once per day.
          Signups count first-time Hack Club accounts connected to Throttle, including staff.
        </p>
        <div className="max-h-80 overflow-auto">
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
            <caption className="sr-only">Daily counts in UTC, newest first</caption>
            <thead className="sticky top-0 bg-white">
              <tr className={theadRow}>
                {["Date", "Visitors", "Devlog DAU", "Signups", "Devlogs", "Hours"].map((label) => (
                  <th key={label} className="px-2 py-2 text-right first:text-left">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {daily.map((row) => (
                <tr key={row.day} className="hover:bg-mist">
                  <th className="px-2 py-2 text-left font-medium">{formatDate(new Date(row.day))}</th>
                  {[row.visitors, row.authors, row.signups, row.posts, hours(row.minutes)].map((value, i) => (
                    <td key={i} className="px-2 py-2">{value ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {daily.some((row) => row.visitors === null) && (
          <p className="text-xs text-hc-muted">A dash means visitor tracking had not started.</p>
        )}
      </section>
      <Metrics values={{
        "New signups": accounts.new,
        "Unique authors": work.authors,
        Devlogs: work.posts,
        "Hours logged": hours(work.design + work.build),
        "Design approvals": design?.approved ?? 0,
        "Build approvals": flight?.approved ?? 0,
        "Hours approved": formatHoursExact((design?.hours ?? 0) + (flight?.hours ?? 0)),
        "Fuel awarded": flight?.fuel ?? 0,
      }} />
      <ShareChart
        title={`Logged hours · last ${days} days`}
        format={hours}
        slices={[
          { label: "Design", value: work.design, color: "var(--color-hc-blue-dark)" },
          { label: "Build", value: work.build, color: "var(--color-hc-purple)" },
        ]}
      />
      <section className={`${panel} overflow-hidden`}>
        <h2 className="px-5 pt-4 text-lg font-bold">Review decisions · last {days} days</h2>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
            <thead>
              <tr className={theadRow}>
                {["Queue", "Decisions", "Approved", "Returned", "Rejected", "Avg. turnaround"].map((label) => (
                  <th className={th} key={label}>
                    {label === "Approved" && <span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-emerald-600" />}
                    {label === "Returned" && <span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-amber-500" />}
                    {label === "Rejected" && <span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-hc-red" />}
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {([["Design", design], ["Build", flight]] as const).map(([label, row]) => (
                <tr key={label}>
                  <th className={td}>{label}</th>
                  <td className={td}>
                    {row?.total ?? 0}
                    {row && <OutcomeBar {...row} />}
                  </td>
                  <td className={td}>{row?.approved ?? 0}</td>
                  <td className={td}>{row?.returned ?? 0}</td>
                  <td className={td}>{row?.rejected ?? 0}</td>
                  <td className={td}>{row ? formatDuration(row.turnaround) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 border-t border-line bg-mist p-5 sm:grid-cols-3">
          <Stat label="Grants approved" value={formatUSD(design?.grants ?? 0)} />
          <Stat label="Of those, marked sent" value={formatUSD(design?.sent ?? 0)} />
          <Stat label="Still to send" value={formatUSD((design?.grants ?? 0) - (design?.sent ?? 0))} />
        </div>
      </section>
      <ShareChart
        title="Current project stages · all dates"
        donut
        slices={Object.entries(STATUS_LABEL).map(([status, label], index) => ({
          label,
          value: stages.find((row) => row.status === status)?.total ?? 0,
          color: stageColors[index],
        }))}
      />
    </div>
  );
}
