import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, EmptyPanel, FilterTabs, Pager, TableSkeleton } from "@/components/admin/AdminUI";
import { FlashProvider, FocusHeading } from "@/components/fulfilment/Flash";
import { Keys } from "@/components/fulfilment/Keys";
import { OrderDetail } from "@/components/fulfilment/OrderDetail";
import { OrderList } from "@/components/fulfilment/OrderList";
import { Poll } from "@/components/fulfilment/Poll";
import { Queue } from "@/components/fulfilment/Queue";
import { buyer } from "@/components/fulfilment/order";
import { fulfilmentHref, perHour } from "@/components/fulfilment/view";
import { cx } from "@/components/ui/cx";
import { parsePage } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import {
  ORDER_FILTERS,
  countOrders,
  getAdminOrder,
  listOrders,
  parseOrderFilter,
  spendSummary,
  type AdminOrder,
  type OrderFilter,
} from "@/lib/orders";
import { usualShop } from "@/lib/shop-items";
import { sourcingEnabled } from "@/lib/sourcing";
import { MAX_CENTS_PER_HOUR, centsPerHour } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "Fulfilment · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const EMPTY: Record<OrderFilter, string> = {
  pending: "Nothing to order. You're all caught up.",
  ordered: "Nothing on the way",
  fulfilled: "No orders done yet",
  cancelled: "No cancelled orders",
  all: "Nobody has ordered anything yet",
};

export default function FulfilmentPage({ searchParams }: Props) {
  return (
    <FlashProvider>
      <div className="space-y-4 pb-16">
        <FocusHeading id="list" as="h1" className="text-2xl font-bold">
          Fulfilment
        </FocusHeading>
        <Suspense fallback={<TableSkeleton />}>
          <Orders searchParams={searchParams} />
        </Suspense>
      </div>
    </FlashProvider>
  );
}

const clock = () => Date.now();

async function Orders({ searchParams }: Props) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const filter = parseOrderFilter(params.filter);
  const asked = typeof params.order === "string" ? params.order : null;
  const [result, counts, spend] = await Promise.all([
    listOrders({ filter, page: parsePage(params.page) }),
    countOrders(),
    spendSummary(),
  ]);
  const now = clock();
  const count: Partial<Record<OrderFilter, number>> = { pending: counts.pending, ordered: counts.ordered };

  return (
    <div className="space-y-4">
      <Facts counts={counts} spend={spend} />
      <FilterTabs
        label="Order status"
        items={ORDER_FILTERS.map((f) => ({
          href: fulfilmentHref({ filter: f.key }),
          label: count[f.key] === undefined ? f.label : `${f.label} ${count[f.key]}`,
          current: f.key === filter,
        }))}
      />
      {filter === "pending" ? (
        <ToOrder orders={result.rows} asked={asked} page={result.page} me={admin.id} now={now} />
      ) : result.rows.length === 0 ? (
        <EmptyPanel>{EMPTY[filter]}</EmptyPanel>
      ) : (
        <OrderList orders={result.rows} current={asked} now={now} />
      )}
      {(result.pageCount > 1 || (filter !== "pending" && result.total > 0)) && (
        <Pager
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          noun={result.total === 1 ? "order" : "orders"}
          hrefFor={(page) => fulfilmentHref({ filter, page })}
        />
      )}
    </div>
  );
}

function Facts({
  counts,
  spend,
}: {
  counts: { pending: number; ordered: number; late: number };
  spend: { costCents: number; fuel: number };
}) {
  const hourly = spend.fuel > 0 ? centsPerHour(spend.costCents, spend.fuel) : null;
  return (
    <p className="-mt-2 text-sm tabular-nums text-hc-muted">
      {counts.pending} to order · {counts.ordered} on the way ·{" "}
      <span className={cx(counts.late > 0 && "font-bold text-hc-orange")}>{counts.late} late</span>
      {hourly !== null && (
        <>
          {" · "}
          <span className={cx(hourly > MAX_CENTS_PER_HOUR && "font-bold text-cherry")}>
            {perHour(hourly)} paid on average, limit {formatUSD(MAX_CENTS_PER_HOUR)}
          </span>
        </>
      )}
    </p>
  );
}

/** The queue, and the one you're on. A phone shows one of the two. */
async function ToOrder({
  orders,
  asked,
  page,
  me,
  now,
}: {
  orders: AdminOrder[];
  asked: string | null;
  page: number;
  me: string;
  now: number;
}) {
  // One asked for by number can be off this page, or already ordered by someone else.
  const chosen = asked ? (orders.find((o) => o.id === asked) ?? (await getAdminOrder(asked))) : null;
  const selected = chosen ?? orders[0] ?? null;
  if (!selected) return <EmptyPanel>{EMPTY.pending}</EmptyPanel>;

  const at = orders.findIndex((o) => o.id === selected.id);
  const href = (o: AdminOrder | undefined) => (o ? fulfilmentHref({ page, order: o.id }) : null);
  // The next one down that nobody else is on, going back to the top at the end.
  const rest = [...orders.slice(at + 1), ...orders.slice(0, Math.max(at, 0))];
  const upNext = rest.find((o) => !buyer(o, me, now).someoneElse) ?? rest[0];

  const searchOn = sourcingEnabled();
  const pending = selected.status === "pending";
  const toBuy = pending && selected.address && selected.item?.buy !== false;
  const usual = toBuy ? await usualShop(selected.itemId) : null;
  const searching = [selected, ...orders].filter((o) => o.sourcing?.status === "searching");
  const waiting = searching.map((o) => `${o.id}:${o.sourcing?.startedAt.getTime()}`);

  return (
    <>
      {waiting.length > 0 && <Poll searches={[...new Set(waiting)].join()} />}
      <Keys current={selected.id} prev={href(orders[at - 1])} next={href(orders[at + 1])} />
      <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)]">
        <nav
          aria-label="Orders to order"
          className={cx(
            "min-w-0 space-y-2 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]",
            chosen && "max-lg:hidden",
          )}
        >
          {orders.length === 0 ? (
            <EmptyPanel>{EMPTY.pending}</EmptyPanel>
          ) : (
            <Queue orders={orders} current={selected.id} page={page} me={me} now={now} />
          )}
          <p className="hidden text-xs text-hc-muted pointer-fine:block">
            J and K move between orders, B buys, C copies the address.
          </p>
        </nav>
        <div className={cx("min-w-0 space-y-3", !chosen && "max-lg:hidden")}>
          <div className="lg:hidden">
            <BackLink href={fulfilmentHref({ page })}>All orders to order</BackLink>
          </div>
          {pending ? (
            <OrderDetail
              order={selected}
              me={me}
              now={now}
              searchOn={searchOn}
              usual={usual}
              nextHref={href(upNext) ?? fulfilmentHref({ page })}
              nextFocus={upNext?.id ?? "list"}
            />
          ) : (
            // Someone else got there first.
            <OrderList orders={[selected]} current={null} now={now} />
          )}
        </div>
      </div>
    </>
  );
}
