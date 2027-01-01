/** A plain bar. The number is always written next to it too. */
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const shown = Math.min(value, max);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={shown}
      className="h-3 overflow-hidden rounded-md border border-hc-dark/60 bg-mist"
    >
      <div className="h-full bg-hc-red" style={{ width: `${(shown / max) * 100}%` }} />
    </div>
  );
}
