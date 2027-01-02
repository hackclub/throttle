import type { ReactNode } from "react";
import { panel } from "@/components/admin/AdminUI";
import { cx } from "@/components/ui/cx";
import { whole } from "./format";

// Charts for the analytics pages. They need no JavaScript: what shows on hover is
// CSS, and every chart has its numbers in a table below it. The colours were
// checked against the dark admin panels, for colour blindness too.

export const COLOR = {
  blue: "#338ced",
  orange: "#e76624",
  teal: "#00a888",
  approved: "#00a888",
  returned: "#d28e05",
  rejected: "#e0455a",
} as const;

export type Series = { label: string; color: string };
export type Column = {
  label: string;
  /** One for each series. */
  values: number[];
};

type Format = (n: number) => string;

/** A panel with a heading. `aside` sits on the right, for a range picker or a number. */
export function Panel({
  title,
  note,
  aside,
  className,
  flush = false,
  children,
}: {
  title: string;
  note?: ReactNode;
  aside?: ReactNode;
  className?: string;
  /** For tables, which bring their own padding. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cx(panel, "min-w-0 py-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-bold">{title}</h2>
          {note && <p className="max-w-[70ch] text-sm text-hc-muted">{note}</p>}
        </div>
        {aside}
      </div>
      <div className={cx("mt-5", !flush && "px-5")}>{children}</div>
    </section>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {series.map((s) => (
        <li key={s.label} className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** A round number at or above `max` that splits into 4 even steps. */
function niceTop(max: number): number {
  if (max <= 4) return 4;
  const size = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n * 4 >= max && (size > 1 || Number.isInteger(n)));
  return (step ?? size * 10) * 4;
}

/** At most about 8 labels, or 4 on a phone, always with the last one. */
function labelStep(count: number, most: number): number {
  return Math.ceil(count / most);
}

function Axis({ top, format }: { top: number; format: Format }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="absolute inset-x-0 flex items-center" style={{ bottom: `${25 * i}%`, height: 0 }}>
          <span className="w-10 shrink-0 pr-2 text-right font-mono text-xs text-hc-muted tabular-nums">
            {format((top * i) / 4)}
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>
      ))}
    </>
  );
}

function Labels({ columns }: { columns: { label: string }[] }) {
  const step = labelStep(columns.length, 8);
  const phoneStep = step * Math.ceil(labelStep(columns.length, 4) / step);
  return (
    <div className="mt-2 flex pl-10" aria-hidden>
      {columns.map((c, i) => (
        <span key={i} className="relative h-4 min-w-0 flex-1 text-xs text-hc-muted">
          {(columns.length - 1 - i) % step === 0 && (
            <span
              className={cx(
                "absolute whitespace-nowrap",
                (columns.length - 1 - i) % phoneStep !== 0 && "max-sm:hidden",
                i === columns.length - 1 && columns.length > 8 ? "right-0" : "left-1/2 -translate-x-1/2",
              )}
            >
              {c.label}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/** Shown while the pointer is on its column, which has to be a `group`. */
function Tip({ column, series, format, place }: { column: Column; series: Series[]; format: Format; place: number }) {
  return (
    <span
      className={cx(
        "pointer-events-none absolute bottom-full z-20 mb-1 hidden min-w-32 rounded-lg border border-line bg-mist px-3 py-2 text-left text-xs whitespace-nowrap shadow-lg group-hover:block",
        place < 0.25 ? "left-0" : place > 0.75 ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      <span className="mb-1 block text-hc-muted">{column.label}</span>
      {series.map((s, i) => (
        <span key={s.label} className="flex items-center gap-2 py-0.5">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: s.color }} />
          <span className="font-mono font-bold tabular-nums">{format(column.values[i])}</span>
          <span className="text-hc-muted">{s.label}</span>
        </span>
      ))}
    </span>
  );
}

/** The same numbers as the chart above it. */
function AsTable({ columns, series, format, caption }: { columns: Column[]; series: Series[]; format: Format; caption: string }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="w-fit cursor-pointer text-hc-muted hover:text-hc-dark">Show as a table</summary>
      <div className="mt-3 max-h-72 overflow-auto">
        <table className="w-full text-right tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-white text-xs text-hc-muted">
            <tr>
              <th scope="col" className="py-1.5 pr-3 text-left font-medium">When</th>
              {series.map((s) => (
                <th key={s.label} scope="col" className="px-3 py-1.5 font-medium">{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {columns.toReversed().map((c, i) => (
              <tr key={i}>
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">{c.label}</th>
                {c.values.map((v, j) => (
                  <td key={j} className="px-3 py-1.5 font-mono">{format(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Columns over time, stacked, or next to each other with `grouped`. */
export function ColumnChart({
  title,
  series,
  columns,
  grouped = false,
  format = whole,
  empty = "Nothing here yet",
}: {
  /** What a screen reader hears. */
  title: string;
  series: Series[];
  columns: Column[];
  grouped?: boolean;
  format?: Format;
  empty?: string;
}) {
  const heights = columns.map((c) => (grouped ? Math.max(0, ...c.values) : c.values.reduce((a, b) => a + b, 0)));
  const max = Math.max(0, ...heights);
  const top = niceTop(max);
  return (
    <div>
      {series.length > 1 && <Legend series={series} />}
      {max === 0 ? (
        <p className="grid h-48 place-items-center text-sm text-hc-muted">{empty}</p>
      ) : (
        <>
          <div aria-hidden className="relative mt-6 h-52">
            <Axis top={top} format={(n) => n.toLocaleString("en-US")} />
            <div className="absolute inset-0 flex pl-10">
              {columns.map((c, i) => (
                <div key={i} className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-px hover:bg-hc-dark/5">
                  {grouped ? (
                    c.values.map((v, j) => (
                      <span
                        key={j}
                        className="max-w-2.5 min-w-0 flex-1 rounded-t"
                        style={{ height: `${(100 * v) / top}%`, backgroundColor: series[j].color }}
                      />
                    ))
                  ) : (
                    <span className="flex h-full w-full max-w-6 flex-col-reverse gap-0.5">
                      {c.values.map(
                        (v, j) =>
                          v > 0 && (
                            <span
                              key={j}
                              className="last:rounded-t"
                              style={{ height: `${(100 * v) / top}%`, backgroundColor: series[j].color }}
                            />
                          ),
                      )}
                    </span>
                  )}
                  <Tip column={c} series={series} format={format} place={i / Math.max(1, columns.length - 1)} />
                </div>
              ))}
            </div>
          </div>
          <Labels columns={columns} />
          <AsTable columns={columns} series={series} format={format} caption={title} />
        </>
      )}
    </div>
  );
}

/** One line over time, with a wash under it. */
export function LineChart({
  title,
  series,
  columns,
  format = whole,
  empty = "Nothing here yet",
}: {
  title: string;
  /** The first is drawn. The others only show on hover and in the table. */
  series: Series[];
  columns: Column[];
  format?: Format;
  empty?: string;
}) {
  const values = columns.map((c) => c.values[0]);
  const top = niceTop(Math.max(0, ...values));
  if (columns.length < 2) return <p className="grid h-48 place-items-center text-sm text-hc-muted">{empty}</p>;
  const x = (i: number) => ((i + 0.5) * 100) / columns.length;
  const y = (v: number) => 100 - (100 * v) / top;
  const line = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const color = series[0].color;
  return (
    <div>
      <div aria-hidden className="relative mt-6 h-52">
        <Axis top={top} format={(n) => n.toLocaleString("en-US")} />
        <div className="absolute inset-0 pl-10">
          <div className="relative h-full">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <polygon points={`${x(0)},100 ${line} ${x(values.length - 1)},100`} fill={color} opacity="0.12" />
              <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="absolute inset-0 flex">
              {columns.map((c, i) => (
                <div key={i} className="group relative h-full min-w-0 flex-1">
                  <span className="absolute inset-y-0 left-1/2 hidden w-px bg-hc-muted group-hover:block" />
                  <span
                    className={cx(
                      "absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white group-hover:block",
                      i === columns.length - 1 ? "block" : "hidden",
                    )}
                    style={{ bottom: `${(100 * values[i]) / top}%`, backgroundColor: color }}
                  />
                  <Tip column={c} series={series} format={format} place={i / (columns.length - 1)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Labels columns={columns} />
      <AsTable columns={columns} series={series} format={format} caption={title} />
    </div>
  );
}

export type BarRow = { key?: string; label: ReactNode; count: number; note?: ReactNode };

/** One bar per row, as long as its share of the biggest. */
export function BarList({
  rows,
  color = COLOR.blue,
  format = whole,
  empty = "Nothing here yet",
}: {
  rows: BarRow[];
  color?: string;
  format?: Format;
  empty?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.count));
  if (rows.length === 0 || max === 0) return <p className="py-6 text-center text-sm text-hc-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.key ?? i}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="font-mono font-medium">{format(r.count)}</span>
              {r.note !== undefined && <span className="ml-2 inline-block min-w-10 text-right text-hc-muted">{r.note}</span>}
            </span>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-mist">
            {r.count > 0 && (
              <div className="h-full min-w-1 rounded-full" style={{ width: `${(100 * r.count) / max}%`, backgroundColor: color }} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
