import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  BannedPill,
  EmptyPanel,
  FilterTabs,
  PageTitle,
  Pager,
  TableSkeleton,
  adminUserHref,
  hrefWith,
  monoLabel,
  panel,
} from "@/components/admin/AdminUI";
import { CopyButton, DeleteOrder, PendingOrderActions, UndoFulfilled } from "@/components/admin/OrderActions";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { OrderStatus } from "@/components/shop/OrderStatus";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { addressLines } from "@/lib/address";
import { parsePage } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import {
  ORDER_FILTERS,
  listOrders,
  parseOrderFilter,
  type AdminOrder,
  type OrderFilter,
} from "@/lib/orders";
import { findShopItem } from "@/lib/shop";

export const metadata: Metadata = { title: "Fulfilment · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const EMPTY: Record<OrderFilter, string> = {
  pending: "Nothing to send. Every order is done",
  fulfilled: "No orders fulfilled yet",
  cancelled: "No cancelled orders",
  all: "Nobody has ordered anything yet",
};

export default function FulfilmentPage({ searchParams }: Props) {
  return (
    <div className="space-y-6">
      <PageTitle title="Fulfilment" />
      <Suspense fallback={<TableSkeleton />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Orders({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const filter = parseOrderFilter(params.filter);
  const result = await listOrders({ filter, page: parsePage(params.page) });
  const hrefFor = (key: OrderFilter, page = 1) =>
    hrefWith("/admin/fulfilment", {
      filter: key === "pending" ? undefined : key,
      page: page > 1 ? page : undefined,
    });

  return (
    <div className="space-y-5">
      <FilterTabs
        label="Order status"
        items={ORDER_FILTERS.map((f) => ({ href: hrefFor(f.key), label: f.label, current: f.key === filter }))}
      />
      {result.rows.length === 0 ? (
        <EmptyPanel>{EMPTY[filter]}</EmptyPanel>
      ) : (
        <ul className="space-y-4">
          {result.rows.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </ul>
      )}
      <Pager
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        noun={result.total === 1 ? "order" : "orders"}
        hrefFor={(page) => hrefFor(filter, page)}
      />
    </div>
  );
}

const STATUS_LABEL = { pending: "To fulfil", fulfilled: "Fulfilled", cancelled: "Cancelled" };

function OrderCard({ order }: { order: AdminOrder }) {
  const item = findShopItem(order.itemId);
  return (
    <li className={cx(panel, "text-sm")}>
      <div className="flex items-start gap-4 px-5 py-4">
        <div className="@container relative size-14 shrink-0">
          {item && <ItemPicture picture={item.picture} sizes="56px" />}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold break-words">{order.itemName}</h2>
          <p className="text-hc-muted">
            #{order.id} · <Fuel amount={order.fuel} /> ·{" "}
            <time dateTime={order.createdAt.toISOString()}>{formatDate(order.createdAt)}</time>
          </p>
        </div>
        <OrderStatus status={order.status} label={STATUS_LABEL[order.status]} />
      </div>

      <div className="grid gap-5 border-t border-line px-5 py-4 sm:grid-cols-2">
        <Detail label="Ordered by">
          <p className="font-medium">
            <Link href={adminUserHref(order.makerNumber)} className="hover:underline">
              {order.makerName}
            </Link>{" "}
            {order.makerBanned && <BannedPill />}
          </p>
          <p className="text-hc-muted">Legal name: {order.makerLegalName}</p>
          <p className="font-mono text-xs leading-5 text-hc-muted">{order.makerEmail}</p>
          {order.makerSlackId && (
            <a
              href={`https://hackclub.slack.com/team/${order.makerSlackId}`}
              target="_blank"
              rel="noreferrer"
              className="text-hc-blue-dark hover:underline"
            >
              Open on Slack
            </a>
          )}
        </Detail>
        <Detail label="Ship to">
          <Address address={order.address} status={order.status} isGrant={!!item?.grant} />
        </Detail>
        {order.makerNote && (
          <Detail label={item?.ask ?? "Their note"} className="sm:col-span-2">
            <p className="whitespace-pre-line">{order.makerNote}</p>
          </Detail>
        )}
      </div>

      <div className="border-t border-line px-5 py-3">
        {order.status === "pending" ? (
          <PendingOrderActions orderId={order.id} fuel={order.fuel} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 break-words">
              <p className="text-hc-muted">
                {STATUS_LABEL[order.status]} by {order.handledBy}
                {order.handledAt && ` on ${formatDate(order.handledAt)}`}
              </p>
              {order.staffNote && <p className="whitespace-pre-line">{order.staffNote}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {order.status === "fulfilled" && <UndoFulfilled orderId={order.id} />}
              <DeleteOrder orderId={order.id} refund={order.status === "fulfilled" ? order.fuel : 0} />
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

function Detail({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0 break-words", className)}>
      <h3 className={cx(monoLabel, "mb-1")}>{label}</h3>
      {children}
    </div>
  );
}

function Address({
  address,
  status,
  isGrant,
}: Pick<AdminOrder, "address" | "status"> & { isGrant: boolean }) {
  if (address === "unreadable") {
    return <p className="text-cherry">We can&apos;t read this address anymore. Ask them for it again.</p>;
  }
  if (!address) {
    return (
      <p className="text-hc-muted">
        {status === "cancelled"
          ? "Address removed"
          : isGrant
            ? "Nothing to ship. Send the grant on HCB to their email."
            : "Nothing to ship. Send it on Slack or by email."}
      </p>
    );
  }
  const lines = addressLines(address);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <address className="min-w-0 not-italic">
        {lines.map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))}
      </address>
      <CopyButton text={lines.join("\n")} label="Copy" />
    </div>
  );
}
