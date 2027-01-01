import Link from "next/link";
import { BannedPill, adminUserHref } from "@/components/admin/AdminUI";
import { Arrived, DeleteOrder, TrackingForm, UndoFulfilled, UndoOrdered } from "@/components/admin/OrderActions";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { formatDate } from "@/lib/format";
import type { AdminOrder } from "@/lib/orders";
import { findShopItem } from "@/lib/shop";
import { centsPerHour, MAX_CENTS_PER_HOUR } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { ItemTile } from "./ItemTile";
import { countryLabel } from "./order";
import { fulfilmentHref, isLate, perHour, waited } from "./view";

/** Orders with nothing left to buy: on the way, done and cancelled. */
export function OrderList({ orders, current, now }: { orders: AdminOrder[]; current: string | null; now: number }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-white">
      {orders.map((order) => (
        <Row key={order.id} order={order} current={order.id === current} now={now} />
      ))}
    </ul>
  );
}

function Row({ order, current, now }: { order: AdminOrder; current: boolean; now: number }) {
  const late = order.status === "ordered" && isLate(order.orderedAt, now);
  const country = order.address ? countryLabel(order) : null;
  return (
    <li
      aria-current={current ? "true" : undefined}
      className={cx(
        "grid gap-x-5 gap-y-2 border-l-2 px-4 py-3 text-sm lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,15rem)]",
        late ? "border-hc-orange" : current ? "border-hc-red" : "border-transparent",
        current && "bg-mist",
      )}
    >
      <div className="flex min-w-0 gap-3">
        <ItemTile itemId={order.itemId} sizes="44px" className="size-11" />
        <div className="min-w-0 break-words">
          <h2 className="font-bold">{order.itemName}</h2>
          <p className="text-hc-muted">
            #{order.id} ·{" "}
            <Link href={adminUserHref(order.makerNumber)} className="hover:underline">
              {order.makerName}
            </Link>
            {country && `, ${country}`} {order.makerBanned && <BannedPill />}
          </p>
        </div>
      </div>

      <div className="min-w-0 break-words tabular-nums">
        {late && (
          <p className="flex items-center gap-1.5 font-bold text-hc-orange">
            <Icon name="alert" size={14} />
            Late, {waited(order.orderedAt as Date, now)} on the way
          </p>
        )}
        <Facts order={order} />
      </div>

      <div className="flex min-w-0 flex-col gap-2 lg:items-end">
        {order.status === "pending" && (
          <Link href={fulfilmentHref({ order: order.id })} className="text-hc-blue-dark hover:underline">
            Open to order it
          </Link>
        )}
        {order.status === "ordered" && (
          <>
            {order.trackingUrl ? (
              <a
                href={order.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-hc-blue-dark hover:underline"
              >
                Tracking
                <Icon name="external" size={14} />
                <span className="sr-only"> for order {order.id} (opens in a new tab)</span>
              </a>
            ) : (
              <div className="w-full">
                <TrackingForm orderId={order.id} />
              </div>
            )}
            <div className="flex gap-2">
              <UndoOrdered orderId={order.id} />
              <Arrived orderId={order.id} />
            </div>
          </>
        )}
        {(order.status === "fulfilled" || order.status === "cancelled") && (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {order.status === "fulfilled" && <UndoFulfilled orderId={order.id} />}
            <DeleteOrder orderId={order.id} refund={order.status === "fulfilled" ? order.fuel : 0} />
          </div>
        )}
      </div>
    </li>
  );
}

function Facts({ order }: { order: AdminOrder }) {
  const date = (d: Date | null) => (d ? formatDate(d) : "");
  const cents = order.costCents;
  const hourly = cents === null ? null : centsPerHour(cents, order.fuel);
  const cost = cents !== null && hourly !== null && (
    <p className={cx(hourly > MAX_CENTS_PER_HOUR && "text-cherry")}>
      {formatUSD(cents)} · {perHour(hourly)}
      {hourly > MAX_CENTS_PER_HOUR && `, ${formatUSD(hourly - MAX_CENTS_PER_HOUR)} over`}
    </p>
  );
  const note = order.staffNote && <p className="whitespace-pre-line text-hc-muted">{order.staffNote}</p>;

  if (order.status === "pending") {
    return <p className="text-hc-muted">To order since {date(order.createdAt)}</p>;
  }
  if (order.status === "cancelled") {
    return (
      <>
        <p className="text-hc-muted">
          Cancelled{order.handledBy && ` by ${order.handledBy}`} {date(order.handledAt)}
        </p>
        {note}
      </>
    );
  }

  const elsewhere = findShopItem(order.itemId)?.buy === false ? "Sent by us" : "Bought elsewhere";
  const source = order.via === "grant" ? "HCB grant" : order.seller || (order.via ? elsewhere : null);
  return (
    <>
      {source && (
        <p>
          {order.sellerUrl ? (
            <a href={order.sellerUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {source}
            </a>
          ) : (
            source
          )}
        </p>
      )}
      {cost}
      <p className="text-hc-muted">
        {order.status === "ordered"
          ? `Ordered ${date(order.orderedAt)}${order.orderedBy ? ` by ${order.orderedBy}` : ""}`
          : `${order.orderedAt && order.via !== "grant" ? "Delivered" : "Sent"} ${date(order.handledAt)}${order.handledBy ? ` by ${order.handledBy}` : ""}`}
      </p>
      {note}
    </>
  );
}
