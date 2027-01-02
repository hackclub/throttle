import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FilterTabs, PageTitle, TableSkeleton, hrefWith } from "@/components/admin/AdminUI";
import { cx } from "@/components/ui/cx";
import {
  applyFilters,
  filterParams,
  isFiltered,
  one,
  parseFilters,
  type Filters,
  type Params,
  type Scope,
} from "@/lib/analytics/filters";
import { loadDataset } from "@/lib/analytics/load";
import { RANGES, type RangeKey } from "@/lib/analytics/time";
import { requireAdmin } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { AnalyticsFilters } from "./AnalyticsFilters";
import { plural, whole } from "./format";

const VIEWS = [
  { key: "overview", label: "Overview", path: "" },
  { key: "queue", label: "Reviews and queue", path: "/queue" },
  { key: "tiers", label: "Projects and tiers", path: "/tiers" },
  { key: "makers", label: "Makers", path: "/makers" },
  { key: "journal", label: "Journal habits", path: "/journal" },
  { key: "changes", label: "Changes", path: "/changes" },
  { key: "explorer", label: "All projects", path: "/explorer" },
] as const;

export type View = (typeof VIEWS)[number]["key"];
export const ANALYTICS = "/admin/analytics";
const pathOf = (view: View) => ANALYTICS + VIEWS.find((v) => v.key === view)!.path;

export type AnalyticsContext = {
  scope: Scope;
  filters: Filters;
  /** One of the page's own parameters. */
  param: (name: string) => string | undefined;
  /** This page with the same filters and these parameters changed. */
  href: (changes: Record<string, string | undefined>) => string;
};

/**
 * The title, tabs and filters around every analytics page. `own` names the
 * parameters that belong to the page, so changing a filter keeps them.
 */
export function AnalyticsPage(props: {
  view: View;
  searchParams: Promise<Params>;
  own?: readonly string[];
  children: (context: AnalyticsContext) => ReactNode;
}) {
  return (
    <div className="space-y-6">
      <Suspense
        fallback={
          <>
            <PageTitle title="Analytics" />
            <TableSkeleton />
          </>
        }
      >
        <Loaded {...props} />
      </Suspense>
    </div>
  );
}

async function Loaded({ view, searchParams, own = [], children }: Parameters<typeof AnalyticsPage>[0]) {
  await requireAdmin();
  const params = await searchParams;
  const filters = parseFilters(params);
  const all = await loadDataset();
  const scope = applyFilters(all, filters);
  const kept = filterParams(filters);
  const keep = Object.fromEntries(
    own.flatMap((name) => {
      const value = one(params[name]);
      return value ? [[name, value]] : [];
    }),
  );
  const shown = scope.projects.length;
  const summary =
    (shown === all.projects.length
      ? plural(shown, "project")
      : `${whole(shown)} of ${plural(all.projects.length, "project")}`) +
    (scope.guarded > 0 ? `, ${plural(scope.guarded, "impossible time")} left out` : "");

  return (
    <>
      <PageTitle title="Analytics">
        <span className="text-sm text-hc-muted">Live, as of {formatDateTime(new Date(scope.now))} UTC</span>
      </PageTitle>
      <FilterTabs
        label="Analytics views"
        items={VIEWS.map((v) => ({ label: v.label, href: hrefWith(pathOf(v.key), kept), current: v.key === view }))}
      />
      <AnalyticsFilters
        // Starts over when the filters change some other way, like the back button.
        key={JSON.stringify(kept)}
        filters={filters}
        keep={keep}
        suggestions={[
          ...new Set([
            ...all.projects.map((p) => p.title),
            ...all.projects.flatMap((p) => scope.maker.get(p.ownerId)?.name ?? []),
          ]),
        ].sort((a, b) => a.localeCompare(b))}
        summary={summary}
        filtered={isFiltered(filters) || !filters.guard}
      />
      {children({
        scope,
        filters,
        param: (name) => one(params[name]),
        href: (changes) => hrefWith(pathOf(view), { ...kept, ...keep, ...changes }),
      })}
    </>
  );
}

/** Small buttons where one is picked. They're links, so the choice is in the URL. */
export function Choices({ label, items }: { label: string; items: { label: string; href: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 rounded-lg border border-line p-1 text-sm">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          scroll={false}
          aria-current={item.current ? "true" : undefined}
          className={cx(
            "rounded-md px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40",
            item.current ? "bg-mist font-medium text-hc-dark" : "text-hc-muted hover:text-hc-dark",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Picks how far back a chart goes. `name` is its parameter. */
export function RangePicker({ href, current, name = "range" }: { href: AnalyticsContext["href"]; current: RangeKey; name?: string }) {
  return (
    <Choices
      label="Time range"
      items={RANGES.map((r) => ({ label: r.label, href: href({ [name]: r.key }), current: r.key === current }))}
    />
  );
}
