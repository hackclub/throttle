import { cx } from "./cx";

type Size = "sm" | "md" | "lg";

// The can is drawn at about 1.09:1, so a fixed height keeps it in proportion.
const HEIGHT: Record<Size, string> = {
  sm: "h-[1.1em]",
  md: "h-[1.35em]",
  lg: "h-[1.6em]",
};

/** The red fuel can on its own. Decorative: pair it with text that says "fuel". */
export function FuelIcon({ size = "sm", className }: { size?: Size; className?: string }) {
  return (
    // A tiny static icon from public/, so a plain img is fine.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/art/fuel.webp"
      alt=""
      width={109}
      height={100}
      draggable={false}
      className={cx("inline-block w-auto shrink-0 align-[-0.22em]", HEIGHT[size], className)}
    />
  );
}

/** Fuel amount: the can, then the number in mono. Screen readers hear "N fuel". */
export function Fuel({
  amount,
  size = "sm",
  className,
}: {
  amount: number;
  size?: Size;
  className?: string;
}) {
  return (
    <span className={cx("inline whitespace-nowrap font-mono tabular-nums", className)}>
      <FuelIcon size={size} className="mr-1" />
      {amount.toLocaleString("en-US")}
      <span className="sr-only"> fuel</span>
    </span>
  );
}
