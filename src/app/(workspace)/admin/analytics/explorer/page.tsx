import type { Metadata } from "next";
import Link from "next/link";
import { Pager, ShadowBannedPill, hrefWith, td, th, theadRow } from "@/components/admin/AdminUI";
import { AnalyticsPage, type AnalyticsContext } from "@/components/analytics/AnalyticsPage";
import { Panel } from "@/components/analytics/Charts";
import { MakerLink, ProjectLink } from "@/components/analytics/Stats";
import { NONE, hours, whole } from "@/components/analytics/format";
import { buttonClass } from "@/components/ui/Button";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import { EXPLORER_SORTS, explorerRows, parseSort, type ExplorerSort } from "@/lib/analytics/explorer";
import { filterParams, type Params } from "@/lib/analytics/filters";
import { formatDate } from "@/lib/format";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "All projects · Analytics · Admin · Throttle" };

const PAGE_SIZE = 50;

const COLUMNS: Record<ExplorerSort, { label: string; number?: boolean; right?: boolean }> = {
  id: { label: "#", number: true, right: true },
  title: { label: "Project" },
  maker: { label: "Maker" },
  tier: { label: "Tier", number: true },
  status: { label: "Stage" },
  hours: { label: "Hours", number: true, right: true },
  entries: { label: "Entries", number: true, right: true },
  reviews: { label: "Reviews", number: true, right: true },
  cut: { label: "Hours cut", number: true, right: true },
  grant: { label: "Grant", number: true, right: true },
  fuel: { label: "Fuel", number: true, right: true },
  created: { label: "Started", number: true, right: true },
};

export default function AnalyticsExplorerPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AnalyticsPage view="explorer" searchParams={searchParams} own={["sort", "page"]}>
      {(context) => <Explorer {...context} />}
    </AnalyticsPage>
  );
}

function Explorer({ scope, filters, param, href }: AnalyticsContext) {
  const sort = parseSort(param("sort"));
  const all = explorerRows(scope, sort);
  const pageCount = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(param("page"))) || 1));
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const download = (what: "projects" | "reviews", label: string) => (
    <a
      href={hrefWith("/admin/analytics/export", {
        what,
        ...filterParams(filters),
        sort: `${sort.down ? "-" : ""}${sort.by}`,
      })}
      download
      className={buttonClass({ variant: "secondary", size: "sm" })}
    >
      {label}
    </a>
  );

  return (
    <Panel
      flush
      title="All projects"
      note="Click a heading to sort."
      aside={
        <div className="flex flex-wrap gap-2">
          {download("projects", "Projects CSV")}
          {download("reviews", "Reviews CSV")}
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-center text-sm text-hc-muted">No projects to show</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[68rem] text-sm">
              <thead>
                <tr className={theadRow}>
                  {EXPLORER_SORTS.map((key) => {
                    const column = COLUMNS[key];
                    const active = sort.by === key;
                    // Numbers start highest first, words A to Z. The active column flips.
                    const down = active ? !sort.down : !!column.number;
                    return (
                      <th
                        key={key}
                        scope="col"
                        aria-sort={active ? (sort.down ? "descending" : "ascending") : undefined}
                        className={cx(th, column.right && "text-right")}
                      >
                        <Link
                          href={href({ sort: `${down ? "-" : ""}${key}`, page: undefined })}
                          scroll={false}
                          className={cx("hover:text-hc-dark", active && "text-hc-dark")}
                        >
                          {column.label}
                          {active && <span aria-hidden> {sort.down ? "↓" : "↑"}</span>}
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const number = cx(td, "text-right font-mono whitespace-nowrap tabular-nums");
                  return (
                    <tr key={r.project.id}>
                      <td className={cx(number, "text-hc-muted")}>{r.project.id}</td>
                      <td className={cx(td, "max-w-72")}>
                        <span className="flex items-center gap-2">
                          <ProjectLink project={r.project} />
                          {r.project.shadowBanned && <ShadowBannedPill />}
                        </span>
                      </td>
                      <td className={cx(td, "max-w-48")}>
                        <MakerLink maker={r.maker} className="block" />
                      </td>
                      <td className={td}>
                        <TierPill tier={r.project.tier} />
                      </td>
                      <td className={td}>
                        <StatusPill status={r.project.status} />
                      </td>
                      <td className={number}>{hours(r.hours)}</td>
                      <td className={number}>{whole(r.entries)}</td>
                      <td className={number}>{whole(r.reviews)}</td>
                      <td className={number}>{r.cut === null ? NONE : hours(r.cut)}</td>
                      <td className={number}>{formatUSD(r.grantCents)}</td>
                      <td className={number}>{whole(r.fuel)}</td>
                      <td className={number}>{formatDate(new Date(r.project.createdAt))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line px-5 pt-4">
            <Pager
              page={page}
              pageCount={pageCount}
              total={all.length}
              noun={all.length === 1 ? "project" : "projects"}
              hrefFor={(n) => href({ page: String(n) })}
            />
          </div>
        </>
      )}
    </Panel>
  );
}
