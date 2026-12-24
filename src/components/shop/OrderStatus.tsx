import { cx } from "@/components/ui/cx";
import type { ShopOrder } from "@/lib/db/schema";

const LOOK: Record<ShopOrder["status"], { label: string; pill: string; dot: string }> = {
  pending: { label: "Getting it ready", pill: "bg-hc-yellow/30", dot: "bg-hc-orange" },
  fulfilled: { label: "Sent", pill: "bg-hc-green/20", dot: "bg-hc-green" },
  cancelled: { label: "Cancelled", pill: "bg-hc-muted/15", dot: "bg-hc-muted" },
};

/** `label` replaces the wording, which is written for the person who ordered. */
export function OrderStatus({ status, label }: { status: ShopOrder["status"]; label?: string }) {
  const look = LOOK[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium text-hc-dark",
        look.pill,
      )}
    >
      <span aria-hidden className={cx("size-1.5 rounded-full", look.dot)} />
      {label ?? look.label}
    </span>
  );
}
