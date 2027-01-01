import Link from "next/link";
import { cx } from "@/components/ui/cx";
import type { AdminOrder } from "@/lib/orders";
import { ItemTile } from "./ItemTile";
import { countryLabel, nextStep } from "./order";
import { fulfilmentHref, waited } from "./view";

type Props = { orders: AdminOrder[]; current: string | null; page: number; me: string; now: number };

/** Only the country of each address gets this far. */
export function Queue({ orders, current, page, me, now }: Props) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
      {orders.map((order) => {
        const step = nextStep(order, me, now);
        const selected = order.id === current;
        return (
          <li key={order.id} data-queue={order.id}>
            <Link
              href={fulfilmentHref({ page, order: order.id })}
              aria-current={selected ? "true" : undefined}
              className={cx(
                "flex gap-3 border-l-2 py-2.5 pr-3 pl-2.5 text-sm transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none focus-visible:ring-inset",
                // The first one is open on wide screens before anything is clicked.
                selected ? "border-hc-red bg-mist" : "border-transparent",
              )}
            >
              <ItemTile itemId={order.itemId} sizes="44px" className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{order.itemName}</span>
                  <span className="shrink-0 text-xs tabular-nums text-hc-muted">
                    <span className="sr-only">waiting </span>
                    {waited(order.createdAt, now)}
                  </span>
                </span>
                <span className="block truncate text-xs text-hc-muted">
                  {[order.makerName, order.address ? (countryLabel(order) ?? "unknown country") : "nothing to ship"].join(", ")}
                </span>
                <span className={cx("block truncate text-xs tabular-nums", step.warn ? "font-bold text-hc-orange" : "text-hc-dark")}>
                  {step.text}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
