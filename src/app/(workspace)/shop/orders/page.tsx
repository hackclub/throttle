import type { Metadata } from "next";
import { Suspense } from "react";
import { ArrivedButton } from "@/components/shop/ArrivedButton";
import { CancelOrder } from "@/components/shop/CancelOrder";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { OrderPlaced } from "@/components/shop/OrderPlaced";
import { OrderStatus } from "@/components/shop/OrderStatus";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { listOrdersForUser, type OwnOrder } from "@/lib/orders";
import type { ShopPicture } from "@/lib/shop";
import { orderedItems } from "@/lib/shop-items";

export const metadata: Metadata = { title: "Your orders · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function OrdersPage({ searchParams }: Props) {
  return (
    <div className="logbook mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl tracking-tight">Your orders</h1>
        <Button href="/shop" variant="secondary">
          Back to the shop
        </Button>
      </header>
      <Suspense fallback={<div aria-hidden className="h-40 rounded-lg border border-line bg-white" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Orders({ searchParams }: Props) {
  const user = await requireUser();
  const [orders, { placed }, find] = await Promise.all([listOrdersForUser(user.id), searchParams, orderedItems()]);
  const justPlaced = orders.find((o) => o.id === placed && o.status === "pending");

  if (orders.length === 0) {
    return (
      <p className="rounded-lg border border-line bg-white px-5 py-10 text-center text-hc-dark/80">
        nothing here yet, stuff you order from the shop shows up here
      </p>
    );
  }
  return (
    <>
      {justPlaced && (
        <OrderPlaced orderId={justPlaced.id} itemId={justPlaced.itemId} item={justPlaced.itemName} />
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} picture={find(order.itemId)?.picture} />
        ))}
      </ul>
    </>
  );
}

function OrderRow({ order, picture }: { order: OwnOrder; picture: ShopPicture | undefined }) {
  return (
    <li className="flex gap-4 px-5 py-4">
      <div className="@container relative size-16 shrink-0 sm:size-20">
        {picture && <ItemPicture picture={picture} sizes="80px" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="font-bold break-words">{order.itemName}</h2>
          <OrderStatus status={order.status} orderedAt={order.orderedAt} />
        </div>
        <p className="mt-1 text-sm text-hc-muted">
          #{order.id} · <Fuel amount={order.fuel} /> ·{" "}
          <time dateTime={order.createdAt.toISOString()}>{formatDate(order.createdAt)}</time>
        </p>
        {order.makerNote && (
          <p className="mt-2 text-sm break-words whitespace-pre-line text-hc-dark/80">
            You wrote: {order.makerNote}
          </p>
        )}
        {order.staffNote && (
          <p className="mt-2 border-l-2 border-hc-red pl-3 text-sm break-words whitespace-pre-line">
            {order.staffNote}
          </p>
        )}
        {order.trackingUrl && (order.status === "ordered" || order.status === "fulfilled") && (
          <p className="mt-2 text-sm">
            <a
              href={order.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-hc-blue-dark hover:underline"
            >
              track your package<span className="sr-only"> for the {order.itemName} (opens in a new tab)</span>
            </a>
          </p>
        )}
        {order.status === "ordered" && (
          <div className="mt-2">
            <ArrivedButton orderId={order.id} item={order.itemName} />
          </div>
        )}
        {order.status === "cancelled" && (
          <p className="mt-2 text-sm text-hc-dark/80">you got your fuel back</p>
        )}
        {order.status === "pending" && (
          <div className="mt-2 -ml-3">
            <CancelOrder orderId={order.id} item={order.itemName} fuel={order.fuel} />
          </div>
        )}
      </div>
    </li>
  );
}
