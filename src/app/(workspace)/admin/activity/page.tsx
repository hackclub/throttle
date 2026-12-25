import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityTable } from "@/components/admin/ActivityTable";
import { EmptyPanel, FilterTabs, PageTitle, Pager, TableSkeleton, hrefWith } from "@/components/admin/AdminUI";
import { ACTIVITY_FILTERS, listActivity, parseActivityFilter, parsePage } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Activity · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function ActivityPage({ searchParams }: Props) {
  return (
    <div className="space-y-6">
      <PageTitle title="Activity" />
      <Suspense fallback={<TableSkeleton />}>
        <Activity searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Activity({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const page = parsePage(params.page);
  const filter = parseActivityFilter(params.filter);
  const result = await listActivity({ page, actions: filter.actions });
  const hrefFor = (key: string, p = 1) =>
    hrefWith("/admin/activity", { filter: key === "all" ? undefined : key, page: p > 1 ? p : undefined });

  return (
    <div className="space-y-5">
      <FilterTabs
        label="Kind of activity"
        items={ACTIVITY_FILTERS.map((f) => ({ href: hrefFor(f.key), label: f.label, current: f === filter }))}
      />
      {result.rows.length === 0 ? (
        <EmptyPanel>Nothing logged{page > 1 ? " on this page" : " yet"}</EmptyPanel>
      ) : (
        <ActivityTable rows={result.rows} />
      )}
      <Pager
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        noun={result.total === 1 ? "entry" : "entries"}
        hrefFor={(p) => hrefFor(filter.key, p)}
      />
    </div>
  );
}
