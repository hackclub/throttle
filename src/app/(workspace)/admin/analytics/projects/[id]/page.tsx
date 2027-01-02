import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, PageTitle, TableSkeleton, adminProjectHref } from "@/components/admin/AdminUI";
import { Panel } from "@/components/analytics/Charts";
import { ComparisonTable, RankList, ReviewTable } from "@/components/analytics/Compare";
import { MakerLink, ProjectLink } from "@/components/analytics/Stats";
import { NONE, decimal, hours, percent, span } from "@/components/analytics/format";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { compareProject } from "@/lib/analytics/compare";
import { applyFilters, parseFilters } from "@/lib/analytics/filters";
import { loadDataset } from "@/lib/analytics/load";
import { requireAdmin } from "@/lib/auth/session";
import { reviewHref } from "@/lib/reviews";

export const metadata: Metadata = { title: "Project · Analytics · Admin · Throttle" };

type Props = { params: Promise<{ id: string }> };

export default function AnalyticsProjectPage({ params }: Props) {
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
  const { id } = await params;
  const scope = applyFilters(await loadDataset(), parseFilters({}));
  const c = compareProject(scope, id);
  if (!c) notFound();
  const { project, habits, allHabits } = c;

  return (
    <>
      <div className="min-w-0 space-y-2 break-words">
        <PageTitle title={project.title} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <StatusPill status={project.status} />
          <TierPill tier={project.tier} />
          <span className="flex min-w-0 gap-1">
            <span className="text-hc-muted">by</span>
            <MakerLink maker={c.maker} />
          </span>
          <Link href={adminProjectHref(project.id)} className={textLink}>
            Admin page
          </Link>
          {c.submissions.length > 0 && (
            <Link href={reviewHref(project.id)} className={textLink}>
              Review
            </Link>
          )}
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Where it ranks" note="Only among projects with hours logged.">
          {c.hours > 0 ? (
            <RankList ranks={c.ranks} />
          ) : (
            <p className="py-6 text-center text-sm text-hc-muted">No hours logged yet, so there is nothing to rank</p>
          )}
        </Panel>

        <Panel flush title="Next to everyone else" note="Hours for a tier and for Throttle, and the per entry numbers, are medians.">
          <ComparisonTable
            columns={["This project", `Tier ${project.tier}`, "All of Throttle"]}
            rows={[
              {
                label: "Hours",
                values: [
                  <span key="hours">
                    {hours(c.hours)}
                    <span className="block text-xs text-hc-muted">
                      {hours(c.design)} design, {hours(c.build)} build
                    </span>
                  </span>,
                  hours(c.tierMedianHours),
                  hours(c.allMedianHours),
                ],
              },
              {
                label: "Share of hours cut",
                values: [percent(c.cuts.rate), percent(c.tierCuts.rate), percent(c.allCuts.rate)],
              },
              { label: "Hours per entry", values: [hours(habits.medianHours), NONE, hours(allHabits.medianHours)] },
              {
                label: "Words per entry",
                values: [decimal(habits.medianWords, 0), NONE, decimal(allHabits.medianWords, 0)],
              },
              { label: "Gap between entries", values: [span(habits.medianGap), NONE, span(allHabits.medianGap)] },
            ]}
          />
          <p className="border-t border-line px-5 pt-4 text-sm text-hc-muted">
            Share of everything its maker logged: <span className="font-mono text-hc-dark">{percent(c.shareOfMaker)}</span>
          </p>
        </Panel>
      </div>

      <Panel flush title="Reviews">
        <ReviewTable rows={c.reviews.map((review) => ({ review }))} makers={scope.maker} />
      </Panel>

      <Panel title="More from this maker">
        {c.siblings.length === 0 ? (
          <p className="py-6 text-center text-sm text-hc-muted">No other projects</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {c.siblings.map((s) => (
              <li key={s.project.id} className="flex items-center gap-3 py-2">
                <ProjectLink project={s.project} className="flex-1" />
                <StatusPill status={s.project.status} />
                <span className="w-16 shrink-0 text-right font-mono tabular-nums">{hours(s.hours)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
