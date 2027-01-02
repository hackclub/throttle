import { cx } from "@/components/ui/cx";
import { MAX_CENTS_PER_HOUR, centsPerHour } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { gapText } from "./view";

type Props = { totalCents: number; fuel: number; beforeShipping: boolean };

export function PerHour({ totalCents, fuel, beforeShipping }: Props) {
  const cents = centsPerHour(totalCents, fuel);
  const over = cents > MAX_CENTS_PER_HOUR;
  return (
    <div className="min-w-0 font-mono tabular-nums">
      <p className={cx("text-sm font-semibold break-words", over && "text-cherry")}>{formatUSD(cents)}/h</p>
      {/* The limit is the mark in the middle. */}
      <div aria-hidden className="relative my-1 h-1 rounded-full bg-line">
        <div
          className={cx("h-full rounded-full", over ? "bg-hc-red" : "bg-hc-green")}
          style={{ width: `${Math.min(100, (cents / (MAX_CENTS_PER_HOUR * 2)) * 100)}%` }}
        />
        <div className="absolute -top-1 left-1/2 h-3 w-px bg-hc-dark" />
      </div>
      <p className={cx("text-xs break-words", over ? "font-semibold text-cherry" : "text-hc-muted")}>
        {gapText(cents)}
        {beforeShipping && ", before shipping"}
      </p>
    </div>
  );
}
