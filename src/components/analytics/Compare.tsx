import type { ReactNode } from "react";
import { td, th, theadRow } from "@/components/admin/AdminUI";
import { SubmissionPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import type { Rank } from "@/lib/analytics/math";
import { waitOf } from "@/lib/analytics/queue";
import type { Maker, ProjectRow, ReviewRow } from "@/lib/analytics/types";
import { formatDate } from "@/lib/format";
import { COLOR } from "./Charts";
import { ProjectLink, ReviewerLink } from "./Stats";
import { NONE, hours, span, whole } from "./format";

// The pieces of the pages that compare one project or maker with everyone else.

/** One row per rank. The bar is fuller the better the rank. */
export function RankList({ ranks }: { ranks: { label: string; rank: Rank | null }[] }) {
  return (
    <ul className="space-y-3">
      {ranks.map(({ label, rank }) => (
        <li key={label}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="min-w-0">{label}</span>
            {rank ? (
              <span className="tabular-nums">
                <span className="font-mono font-medium">Top {rank.topPercent}%</span>
                <span className="ml-2 font-mono text-hc-muted">
                  #{whole(rank.rank)} of {whole(rank.total)}
                </span>
              </span>
            ) : (
              <span className="text-hc-muted">{NONE}</span>
            )}
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-mist">
            {rank && (
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(2, 100 - rank.topPercent + 1)}%`, backgroundColor: COLOR.blue }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ComparisonTable({
  columns,
  rows,
}: {
  columns: string[];
  /** One value for each column. */
  rows: { label: string; values: ReactNode[] }[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>
              <span className="sr-only">Measure</span>
            </th>
            {columns.map((c) => (
              <th key={c} scope="col" className={cx(th, "text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className={cx(td, "text-left font-normal")}>
                {r.label}
              </th>
              {r.values.map((v, i) => (
                <td key={columns[i]} className={cx(td, "text-right align-top font-mono tabular-nums")}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** In the order given. With `project` on the rows, it gets its own column. */
export function ReviewTable({
  rows,
  makers,
}: {
  rows: { review: ReviewRow; project?: ProjectRow }[];
  makers: Map<string, Maker>;
}) {
  if (rows.length === 0) return <p className="px-5 py-6 text-center text-sm text-hc-muted">No reviews yet</p>;
  const withProject = rows.some((r) => r.project);
  const number = cx(td, "text-right font-mono whitespace-nowrap tabular-nums");
  return (
    <div className="overflow-x-auto">
      <table className={cx("w-full text-sm", withProject ? "min-w-[52rem]" : "min-w-[42rem]")}>
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>Date</th>
            {withProject && <th scope="col" className={th}>Project</th>}
            <th scope="col" className={th}>Kind</th>
            <th scope="col" className={th}>Result</th>
            <th scope="col" className={th}>Reviewer</th>
            <th scope="col" className={cx(th, "text-right")}>Sent in</th>
            <th scope="col" className={cx(th, "text-right")}>Approved</th>
            <th scope="col" className={cx(th, "text-right")}>Waited</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ review, project }) => (
            <tr key={review.id}>
              <td className={cx(td, "whitespace-nowrap")}>{formatDate(new Date(review.createdAt))}</td>
              {project && (
                <td className={cx(td, "max-w-56")}>
                  <ProjectLink project={project} className="block" />
                </td>
              )}
              <td className={cx(td, "whitespace-nowrap")}>
                {review.kind === "design" ? "Design Review" : "Build Review"}
              </td>
              <td className={td}>
                <SubmissionPill status={review.result} />
              </td>
              <td className={cx(td, "max-w-48 truncate")}>
                <ReviewerLink reviewer={makers.get(review.reviewerId) ?? null} />
              </td>
              <td className={number}>{hours(review.claimed)}</td>
              <td className={number}>{review.result === "approved" ? hours(review.approved) : NONE}</td>
              <td className={number}>{span(waitOf(review))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
