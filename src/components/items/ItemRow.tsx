import type { ReactNode } from "react";
import { Fuel } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import type { AdminItem } from "@/lib/shop-items";
import { formatUSD } from "@/lib/tiers";
import { PerHour } from "./PerHour";
import { Tile } from "./Tile";
import { safeLink, totalOf } from "./view";

type Props = {
  item: AdminItem;
  open: boolean;
  onToggle: () => void;
  /** The editor, when open. */
  children?: ReactNode;
};

export function ItemRow({ item, open, onToggle, children }: Props) {
  const total = totalOf(item);
  const link = safeLink(item.vendorUrl);
  const free = (item.kind === "digital" || item.kind === "self") && total === 0;
  const editorId = `editor-${item.key}`;

  return (
    <li className={cx("scroll-mt-3", open && "bg-mist/40")}>
      <div className="@container relative px-3 py-2.5 hover:bg-mist/60">
        <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 @2xl:grid-cols-[3rem_minmax(0,1fr)_7rem_12rem_9.5rem] @2xl:gap-x-6">
          <Tile picture={item.now.picture} sizes="48px" className="size-12" />

          <div className="min-w-0 text-sm break-words">
            <p className="font-bold">
              {/* Stretched over the row, so the whole line opens it. */}
              <button
                type="button"
                id={`item-${item.key}`}
                aria-expanded={open}
                aria-controls={open ? editorId : undefined}
                onClick={onToggle}
                className="cursor-pointer text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-hc-blue/60 focus-visible:after:ring-inset"
              >
                {item.title}
              </button>
              {item.hidden && <span className="ml-2 text-xs font-normal text-hc-orange">Hidden</span>}
            </p>
            {item.kind !== "grant" && (item.vendor || link) && (
              <p className="text-hc-muted">
                {link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative z-10 rounded-sm text-hc-blue-dark underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
                  >
                    {item.vendor || new URL(link).hostname.replace(/^www\./, "")}
                    <Icon name="external" size={12} className="ml-1 inline" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  item.vendor
                )}
              </p>
            )}
            {item.staffNote && <p className="line-clamp-2 text-xs text-hc-muted">{item.staffNote}</p>}
            {item.paid && (
              <p className="text-xs text-hc-muted tabular-nums">
                Paid {formatUSD(item.paid.averageCents)} on average, {item.paid.orders}{" "}
                {item.paid.orders === 1 ? "order" : "orders"}
              </p>
            )}
          </div>

          <div className="col-start-2 flex min-w-0 flex-wrap items-start gap-x-4 gap-y-1 @md:grid @md:grid-cols-[9rem_minmax(0,1fr)_9.5rem] @md:gap-x-3 @2xl:contents">
            <p className="min-w-0 text-sm @2xl:text-right">
              <Fuel amount={item.now.fuel} />
            </p>

            <div className="min-w-0 font-mono text-sm break-words tabular-nums @2xl:text-right">
              {total === null ? (
                <p className="text-hc-muted">Not filled in</p>
              ) : (
                <>
                  <p className="font-semibold">
                    <span className="sr-only">Costs us </span>
                    {formatUSD(total)}
                  </p>
                  <p className="text-xs text-hc-muted">
                    {item.kind === "grant"
                      ? "face value"
                      : item.shippingCents === null
                        ? "before shipping"
                        : item.shippingCents === 0
                          ? "free shipping"
                          : `${formatUSD(item.costCents ?? 0)} + ${formatUSD(item.shippingCents)} shipping`}
                  </p>
                </>
              )}
            </div>

            <div className="w-40 min-w-0 @md:w-auto @md:max-w-40">
              {free ? (
                <p className="text-sm text-hc-muted">Costs nothing</p>
              ) : (
                total !== null && (
                  <PerHour totalCents={total} fuel={item.now.fuel} beforeShipping={item.shippingCents === null} />
                )
              )}
            </div>
          </div>
        </div>
      </div>
      {open && (
        <div id={editorId} className="border-t border-line">
          {children}
        </div>
      )}
    </li>
  );
}
