import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, BannedPill, TableSkeleton, adminUserHref, td, th, theadRow } from "@/components/admin/AdminUI";
import { Panel } from "@/components/analytics/Charts";
import { ComparisonTable, RankList, ReviewTable } from "@/components/analytics/Compare";
import { MiniStats, ProjectLink } from "@/components/analytics/Stats";
import { decimal, hours, percent, plural, span, whole } from "@/components/analytics/format";
import { Avatar } from "@/components/ui/Avatar";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import { compareMaker } from "@/lib/analytics/compare";
import { applyFilters, parseFilters } from "@/lib/analytics/filters";
import { loadDataset } from "@/lib/analytics/load";
import { requireAdmin } from "@/lib/auth/session";
import { profileHref } from "@/lib/profiles";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Maker · Analytics · Admin · Throttle" };

type Props = { params: Promise<{ number: string }> };

export default function AnalyticsMakerPage({ params }: Props) {
  return (
    <div className="space-y-6">
      <BackLink href="/admin/analytics">Analytics</BackLink>
      <Suspense fallback={<TableSkeleton />}>
        <Compared params={params} />
      </Suspense>
    </div>
  );
}

const textLink = "text-hc-blue-dark hover:underline";

async function Compared({ params }: Props) {
  await requireAdmin();
  const { number } = await params;
  if (!/^[1-9]\d{0,8}$/.test(number)) notFound();
  const scope = applyFilters(await loadDataset(), parseFilters({}));
  const c = compareMaker(scope, Number(number));
  if (!c) notFound();
  const { row, habits, allHabits } = c;
  const { maker } = row;

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Avatar name={maker.name} url={maker.avatarUrl} className="size-14 text-xl" />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl font-bold break-words">{maker.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            {maker.banned && <BannedPill />}
            <Link href={adminUserHref(maker.number)} className={textLink}>
              Admin page
            </Link>
            <Link href={profileHref(maker.number)} className={textLink}>
              Profile
            </Link>
          </div>
        </div>
      </header>

      <MiniStats
        items={[
          { label: "Projects", value: whole(row.projects) },
          { label: "Funded", value: whole(row.funded) },
          { label: "Airborne", value: whole(row.airborne) },
          { label: "Hours", value: hours(row.hours) },
          { label: "Fuel earned", value: whole(row.fuel) },
          { label: "Grants", value: formatUSD(row.grantCents) },
          { label: "Streak now", value: plural(row.streak, "day") },
          { label: "Longest streak", value: plural(row.longestStreak, "day") },
        ]}
      />

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Where they rank" note="Only among makers with hours logged.">
          {row.hours > 0 ? (
            <RankList ranks={c.ranks} />
          ) : (
            <p className="py-6 text-center text-sm text-hc-muted">No hours logged yet, so there is nothing to rank</p>
          )}
        </Panel>

        <Panel flush title="Next to everyone else" note="The per entry numbers and the gap are medians.">
          <ComparisonTable
            columns={["This maker", "All of Throttle"]}
            rows={[
              { label: "Hours a project", values: [hours(c.hoursEach), hours(c.allHoursEach)] },
              { label: "Approval rate", values: [percent(c.approvalRate), percent(c.allApprovalRate)] },
              { label: "Share of hours cut", values: [percent(row.cuts.rate), percent(c.allCuts.rate)] },
              { label: "Hours per entry", values: [hours(habits.medianHours), hours(allHabits.medianHours)] },
              { label: "Words per entry", values: [decimal(habits.medianWords, 0), decimal(allHabits.medianWords, 0)] },
              { label: "Gap between entries", values: [span(habits.medianGap), span(allHabits.medianGap)] },
            ]}
          />
        </Panel>
      </div>

      <Panel flush title="Projects">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>Project</th>
                <th scope="col" className={th}>Stage</th>
                <th scope="col" className={th}>Tier</th>
                <th scope="col" className={cx(th, "text-right")}>Hours</th>
                <th scope="col" className={cx(th, "text-right")}>Entries</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {c.projects.map((p) => (
                <tr key={p.project.id}>
                  <td className={cx(td, "max-w-64")}>
                    <ProjectLink project={p.project} className="block" />
                  </td>
                  <td className={td}>
                    <StatusPill status={p.project.status} />
                  </td>
                  <td className={td}>
                    <TierPill tier={p.project.tier} />
                  </td>
                  <td className={cx(td, "text-right font-mono tabular-nums")}>{hours(p.hours)}</td>
                  <td className={cx(td, "text-right font-mono tabular-nums")}>{whole(p.entries)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel flush title="Reviews">
        <ReviewTable rows={c.reviews} makers={scope.maker} />
      </Panel>
    </>
  );
}
