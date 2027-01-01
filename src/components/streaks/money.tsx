import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { bonusFuel } from "@/lib/streaks";

export type Percents = {
  streakDays: number;
  streakPercent: number;
  resolutionPercent: number;
  resolution: "none" | "open" | "kept";
};

export type BonusLine = { kind: "streak" | "resolution"; percent: number; fuel: number };

export const BONUS_NAME: Record<BonusLine["kind"], string> = {
  streak: "Streak bonus",
  resolution: "Resolution bonus",
};

/** Each bonus on its own, rounded the way the server pays it. */
export function previewBonuses(base: number, p: Percents): BonusLine[] {
  return (
    [
      { kind: "streak", percent: p.streakPercent },
      { kind: "resolution", percent: p.resolutionPercent },
    ] as const
  )
    .map((b) => ({ ...b, fuel: bonusFuel(base, b.percent) }))
    .filter((b) => b.fuel > 0);
}

export function totalFuel(base: number, lines: BonusLine[]): number {
  return lines.reduce((sum, b) => sum + b.fuel, base);
}

/** Base, each bonus and the total. Just the base when there's no bonus. */
export function FuelBreakdown({ base, lines, className }: { base: number; lines: BonusLine[]; className?: string }) {
  if (lines.length === 0) return <Fuel amount={base} />;
  const row = "flex justify-between gap-4";
  return (
    <span className={cx("block max-w-64", className)}>
      <span className={row}>
        <span>Base</span>
        <Fuel amount={base} />
      </span>
      {lines.map((b) => (
        <span key={b.kind} className={row}>
          <span>
            {BONUS_NAME[b.kind]} +{b.percent}%
          </span>
          <Fuel amount={b.fuel} />
        </span>
      ))}
      <span className={cx(row, "border-t border-line font-bold")}>
        <span>Total</span>
        <Fuel amount={totalFuel(base, lines)} />
      </span>
    </span>
  );
}
