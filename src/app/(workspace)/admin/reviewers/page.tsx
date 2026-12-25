import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  EmptyPanel,
  PageTitle,
  RolePill,
  TableSkeleton,
  adminUserHref,
  hrefWith,
  panel,
  td,
  th,
  theadRow,
} from "@/components/admin/AdminUI";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate, formatDuration } from "@/lib/format";
import { listReviewers, parseWeek, type ReviewerRow, type Week } from "@/lib/reviewer-stats";

export const metadata: Metadata = { title: "Reviewers · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function ReviewersPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle title="Reviewers" />
          <TableSkeleton rows={4} />
        </div>
      }
    >
      <Reviewers searchParams={searchParams} />
    </Suspense>
  );
}

async function Reviewers({ searchParams }: Props) {
  await requireAdmin();
  const week = parseWeek((await searchParams).week, new Date());
  const rows = await listReviewers(week);
  return (
    <div className="space-y-6">
      <PageTitle title="Reviewers">
        <WeekPicker week={week} />
      </PageTitle>
      {rows.length === 0 ? <EmptyPanel>No reviewers yet</EmptyPanel> : <ReviewersTable rows={rows} />}
      <p className="text-sm text-hc-muted">
        Weeks run Monday to Sunday, in UTC. Average wait is how long makers waited for a decision. Give someone the
        reviewer role on their page in Users.
      </p>
    </div>
  );
}

function WeekPicker({ week }: { week: Week }) {
  const arrow = buttonClass({ variant: "secondary", size: "sm", className: "px-2" });
  const hrefFor = (day: string) => hrefWith("/admin/reviewers", { week: day });
  return (
    <div className="flex items-center gap-2 text-sm">
      <Link href={hrefFor(week.previous)} aria-label="Previous week" className={arrow}>
        <Icon name="chevron-left" />
      </Link>
      <span className="font-medium">
        {formatDate(week.start)} – {formatDate(week.end)}
      </span>
      {week.next ? (
        <Link href={hrefFor(week.next)} aria-label="Next week" className={arrow}>
          <Icon name="chevron-right" />
        </Link>
      ) : (
        <span aria-disabled="true" className={arrow}>
          <Icon name="chevron-right" />
        </span>
      )}
    </div>
  );
}

const COLUMNS = ["Reviews", "Approved", "Sent back", "Rejected", "Average wait"];

function ReviewersTable({ rows }: { rows: ReviewerRow[] }) {
  return (
    <div className={cx(panel, "overflow-x-auto")}>
      <table className="w-full min-w-[42rem] text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>
              Reviewer
            </th>
            {COLUMNS.map((label) => (
              <th key={label} scope="col" className={cx(th, "text-right")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={cx(td, "max-w-64")}>
                <span className="flex items-center gap-2">
                  <Avatar name={r.name} url={r.avatarUrl} className="size-6 text-xs" />
                  <Link href={adminUserHref(r.number)} className="truncate font-medium hover:underline">
                    {r.name}
                  </Link>
                  <RolePill role={r.role} />
                </span>
              </td>
              {[r.total, r.approved, r.returned, r.rejected].map((n, i) => (
                <td
                  key={COLUMNS[i]}
                  className={cx(
                    td,
                    "text-right font-mono tabular-nums",
                    i === 0 && "font-bold",
                    n === 0 && "text-hc-muted",
                  )}
                >
                  {n}
                </td>
              ))}
              <td className={cx(td, "text-right font-mono tabular-nums")}>
                {r.waitSeconds === null ? <span className="text-hc-muted">-</span> : formatDuration(r.waitSeconds)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
