import { cx } from "@/components/ui/cx";

/** A tank that fills towards the price, with marks at each quarter. */
export function FuelGauge({
  fuel,
  price,
  name,
  className,
}: {
  fuel: number;
  price: number;
  name: string;
  className?: string;
}) {
  const filled = Math.min(fuel, price);
  return (
    <div
      role="progressbar"
      aria-label={`Fuel towards ${name}`}
      aria-valuemin={0}
      aria-valuemax={price}
      aria-valuenow={filled}
      aria-valuetext={`${fuel.toLocaleString("en-US")} of ${price.toLocaleString("en-US")} fuel`}
      className={cx("relative h-3 overflow-hidden rounded-sm border border-hc-dark/60 bg-mist", className)}
    >
      <div className="h-full bg-hc-red" style={{ width: `${(filled / price) * 100}%` }} />
      {[25, 50, 75].map((at) => (
        <span key={at} className="absolute top-0 h-1.5 w-px bg-hc-dark/60" style={{ left: `${at}%` }} />
      ))}
    </div>
  );
}
