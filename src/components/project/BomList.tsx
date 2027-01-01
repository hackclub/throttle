import { lineCents, type BomRow } from "@/lib/bom";
import { formatUSD } from "@/lib/tiers";

/** A parts list, read only. */
export function BomList({ rows }: { rows: BomRow[] }) {
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-white text-sm">
      {rows.map((row, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-3">
          <span className="min-w-0 flex-1 break-words">
            {row.link ? (
              <a href={row.link} target="_blank" rel="noopener noreferrer" className="text-hc-blue-dark hover:underline">
                {row.part}
              </a>
            ) : (
              row.part
            )}
          </span>
          <span className="font-mono text-xs tabular-nums">
            {row.qty} × {formatUSD(row.unitPriceCents)} = {formatUSD(lineCents(row))}
          </span>
        </li>
      ))}
    </ul>
  );
}
