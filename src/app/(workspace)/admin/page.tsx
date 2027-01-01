import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityTable } from "@/components/admin/ActivityTable";
import { EmptyPanel, PageTitle, monoLabel, panel } from "@/components/admin/AdminUI";
import { GrantsToSend } from "@/components/review/GrantsToSend";
import { Icon } from "@/components/ui/Icon";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/cx";
import { getOverviewStats, listActivity, listOldestPending } from "@/lib/admin";
import { countToSend } from "@/lib/airtable";
import { requireAdmin } from "@/lib/auth/session";
import { formatDuration } from "@/lib/format";
import { countOrders } from "@/lib/orders";
import { listGrantsToSend, reviewHref } from "@/lib/reviews";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Admin · Throttle" };

export default function AdminOverviewPage() {
  return (
    <div className="space-y-6">
      <PageTitle title="Overview">
        <Link href="/admin/stats" className="text-sm font-bold text-hc-blue-dark hover:underline">
          View stats
        </Link>
      </PageTitle>
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview />
      </Suspense>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className={cx(panel, "h-[76px]")} />
      <div className={cx(panel, "h-48")} />
      <div className={cx(panel, "h-72")} />
    </div>
  );
}

async function Overview() {
  await requireAdmin();
  const [stats, pending, grants, toSend, orders, activity] = await Promise.all([
    getOverviewStats(),
    listOldestPending(5),
    listGrantsToSend(),
    countToSend(),
    countOrders(),
    listActivity({ page: 1, pageSize: 15 }),
  ]);
  const grantTotal = grants.reduce((sum, g) => sum + g.grantCents, 0);

  const statItems = [
    { label: "Pending design", value: stats.pendingDesign },
    { label: "Pending build", value: stats.pendingFlight },
    {
      label: "Oldest wait",
      value: stats.oldestSeconds === null ? "-" : formatDuration(stats.oldestSeconds),
    },
    {
      label: "Grants to send",
      value: (
        <>
          {grants.length}
          <span className="text-sm text-hc-muted"> · {formatUSD(grantTotal)}</span>
        </>
      ),
    },
    { label: "Makers", value: stats.makers.toLocaleString("en-US") },
    { label: "Aircraft airborne", value: stats.airborne.toLocaleString("en-US") },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        {statItems.map((s) => (
          <Stat key={s.label} label={s.label} value={s.value} className="bg-white px-5 py-4" />
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Needs attention</h2>
        {pending.length === 0 ? (
          <EmptyPanel>Queue&apos;s clear</EmptyPanel>
        ) : (
          <ul className={cx(panel, "divide-y divide-line overflow-hidden")}>
            {pending.map((p) => (
              <li key={p.id}>
                <Link
                  href={reviewHref(p.projectId)}
                  className="flex items-center gap-4 px-5 py-3 text-sm transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:outline-none"
                >
                  <span className={cx(monoLabel, "w-14 shrink-0 capitalize")}>{p.kind}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.title}</span>
                    <span className="block truncate text-hc-muted">{p.makerName}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-hc-dark/80">
                    waiting {formatDuration(p.waitingSeconds)}
                  </span>
                  <Icon name="chevron-right" className="shrink-0 text-hc-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {grants.length > 0 && <GrantsToSend grants={grants} />}
        {toSend > 0 && (
          <Link
            href="/admin/approved"
            className={cx(
              panel,
              "flex items-center gap-4 px-5 py-3 text-sm font-medium transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:outline-none",
            )}
          >
            <span className="flex-1">
              {toSend} approved {toSend === 1 ? "review" : "reviews"} to send to Airtable
            </span>
            <Icon name="chevron-right" className="shrink-0 text-hc-muted" />
          </Link>
        )}
        {orders.pending + orders.late > 0 && (
          <Link
            href={orders.pending > 0 ? "/admin/fulfilment" : "/admin/fulfilment?filter=ordered"}
            className={cx(
              panel,
              "flex items-center gap-4 px-5 py-3 text-sm font-medium transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:outline-none",
            )}
          >
            <span className="flex-1">
              {orders.pending} shop {orders.pending === 1 ? "order" : "orders"} to order
              {orders.late > 0 && `, ${orders.late} on the way over three weeks`}
            </span>
            <Icon name="chevron-right" className="shrink-0 text-hc-muted" />
          </Link>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium">Recent activity</h2>
          <Link href="/admin/activity" className="text-sm text-hc-blue-dark hover:underline">
            See the full log
          </Link>
        </div>
        {activity.rows.length === 0 ? (
          <EmptyPanel>Nothing logged yet</EmptyPanel>
        ) : (
          <ActivityTable rows={activity.rows} />
        )}
      </section>
    </div>
  );
}
