import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { MAX_CENTS_PER_HOUR, MIN_TRUST, totalCents, type SellerOption } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { perHour, rate } from "./view";

type Props = {
  option: SellerOption;
  labels: string[];
  fuel: number;
  countryName: string;
  /** The best pick: bigger, with its reasons already open. */
  lead: boolean;
  chosen: boolean;
  /** Missing when it can't be bought. */
  onBuy?: () => void;
};

export function OptionRow({ option, labels, fuel, countryName, lead, chosen, onBuy }: Props) {
  const hourly = rate(option, fuel);
  const shipping = option.shippingCents;
  const cantShip = option.shipsToCountry === "no";
  const soldOut = option.inStock === false;
  const lowTrust = option.trust.score < MIN_TRUST;

  return (
    <li
      className={cx(
        "@container relative py-2.5 pr-1 pl-3",
        chosen && "before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-hc-red",
      )}
    >
      <div className={cx(!onBuy && "opacity-60")}>
        <div className="grid grid-cols-[minmax(7.25rem,1fr)_minmax(0,1fr)_3.5rem] gap-x-3 gap-y-1 @md:grid-cols-[minmax(0,1fr)_6.75rem_6.75rem_2.75rem] @md:gap-x-3 @2xl:grid-cols-[minmax(0,1fr)_9rem_8.5rem_3.5rem] @2xl:gap-x-4">
          <div className="col-span-3 min-w-0 break-words @md:col-span-1">
            {labels.length > 0 && <p className="text-xs font-bold text-hc-blue-dark">{labels.join(", ")}</p>}
            <p className={cx(lead ? "text-lg leading-snug" : "text-sm", "font-bold")}>
              {option.seller} <span className="inline-block max-w-full text-xs font-normal break-all text-hc-muted">{option.domain}</span>
              {chosen && <span className="sr-only"> (chosen)</span>}
            </p>
            <a
              href={option.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm underline decoration-line underline-offset-2 hover:decoration-hc-muted"
            >
              {option.title}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>

          <div className="font-mono tabular-nums @md:text-right">
            <p className={cx(lead ? "text-xl" : "text-sm", "font-semibold")}>{formatUSD(totalCents(option))}</p>
            <p className="text-xs text-hc-muted">
              {shipping === null
                ? "shipping not shown"
                : shipping === 0
                  ? "free shipping"
                  : `${formatUSD(option.itemCents)} + ${formatUSD(shipping)}`}
            </p>
            {!/^(US ?)?\$/.test(option.listedPrice) && <p className="text-xs text-hc-muted">listed {option.listedPrice}</p>}
          </div>

          <div className="font-mono tabular-nums">
            <p className={cx(lead ? "text-base" : "text-sm", "font-semibold", hourly.over && "text-cherry")}>
              {perHour(hourly.cents)}
            </p>
            {/* The limit is the mark in the middle. */}
            <div aria-hidden className="relative my-1 h-1 rounded-full bg-mist">
              <div
                className={cx("h-full rounded-full", hourly.over ? "bg-hc-red" : "bg-hc-green")}
                style={{ width: `${Math.min(100, (hourly.cents / (MAX_CENTS_PER_HOUR * 2)) * 100)}%` }}
              />
              <div className="absolute -top-1 left-1/2 h-3 w-px bg-hc-dark" />
            </div>
            <p className={cx("text-xs", hourly.over ? "font-semibold text-cherry" : "text-hc-muted")}>
              {hourly.gap}
              {shipping === null && ", before shipping"}
            </p>
          </div>

          <p className="text-right tabular-nums">
            <span className={cx("font-mono font-semibold", lead ? "text-xl" : "text-sm", lowTrust && "text-cherry")}>
              {option.trust.score}
            </span>
            <span className="sr-only"> out of 100</span>
            <span className={cx("block text-xs", lowTrust ? "text-cherry" : "text-hc-muted")}>
              {lowTrust ? "low trust" : "trust"}
            </span>
          </p>
        </div>

      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs">
        <ul className={cx("flex flex-wrap gap-x-4 gap-y-0.5 text-hc-muted", !onBuy && "opacity-80")}>
          <li className={cx(cantShip && "font-bold text-cherry")}>
            {cantShip
              ? `Doesn't ship to ${countryName}`
              : option.shipsToCountry === "yes"
                ? `Ships to ${countryName}`
                : `Might not ship to ${countryName}`}
          </li>
          <li className={cx(soldOut && "font-bold text-cherry")}>
            {soldOut ? "Out of stock" : option.inStock ? "In stock" : "Stock not shown"}
          </li>
          <li>{option.delivery ? `Arrives in ${option.delivery}` : "Delivery time not shown"}</li>
        </ul>
        {!lead && (
          <details className="min-w-0 open:w-full">
            <summary className="cursor-pointer rounded-sm py-1 text-hc-muted hover:text-hc-dark focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none">
              Why {option.trust.score}
              <span className="sr-only"> for {option.seller}</span>
            </summary>
            <Reasons option={option} />
          </details>
        )}
        {onBuy && !chosen && (
          <a
            href={option.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onBuy}
            onAuxClick={(e) => e.button === 1 && onBuy()}
            className="ml-auto inline-flex items-center gap-1 rounded-sm py-1 text-sm font-medium text-hc-blue-dark hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
          >
            Buy here instead
            <Icon name="external" size={14} />
            <span className="sr-only">: {option.seller} (opens in a new tab)</span>
          </a>
        )}
      </div>
      {lead && <Reasons option={option} />}

      {option.warning && (
        <p className="mt-1 flex gap-1.5 text-sm">
          <Icon name="alert" size={14} className="mt-1 shrink-0 text-hc-orange" />
          <span className="min-w-0 break-words">Check: {option.warning}</span>
        </p>
      )}
    </li>
  );
}

function Reasons({ option }: { option: SellerOption }) {
  return (
    <ul className="flex min-w-0 flex-wrap gap-x-4 gap-y-0.5 py-1 text-xs">
      {option.trust.reasons.map((r) => (
        <li key={r.label} className="flex items-center gap-1 break-words">
          <Icon name={r.good ? "check" : "x"} size={12} className={r.good ? "text-hc-green" : "text-cherry"} />
          <span className="sr-only">{r.good ? "Good:" : "Bad:"}</span>
          {r.label}
        </li>
      ))}
    </ul>
  );
}
