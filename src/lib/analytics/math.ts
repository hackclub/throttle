// Small statistics helpers. Empty input gives null where a number would be made up.

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

export const mean = (values: number[]): number | null => (values.length ? sum(values) / values.length : null);

/** p from 0 to 1, in between two values when it falls between them. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

export const median = (values: number[]): number | null => percentile(values, 0.5);

/** part / whole from 0 to 1, or null when there is no whole. */
export const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);

/** How uneven a split is: 0 when everyone has the same, close to 1 when one person has it all. */
export function gini(values: number[]): number | null {
  const sorted = values.filter((v) => v >= 0).sort((a, b) => a - b);
  const total = sum(sorted);
  const n = sorted.length;
  if (n === 0 || total === 0) return null;
  const weighted = sorted.reduce((acc, v, i) => acc + (i + 1) * v, 0);
  return (2 * weighted) / (n * total) - (n + 1) / n;
}

export type Band = { label: string; count: number };

/** Counts values per band. Each band holds `from` up to, but not including, the next band's `from`. */
export function bands(values: number[], edges: { from: number; label: string }[]): Band[] {
  return edges.map(({ from, label }, i) => {
    const to = edges[i + 1]?.from ?? Infinity;
    return { label, count: values.filter((v) => v >= from && v < to).length };
  });
}

/** Groups by key, keeping the order things came in. */
export function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export type Rank = {
  rank: number;
  total: number;
  /** 1 is the best 1%. */
  topPercent: number;
};

/** Where a value sits in a list that includes it, highest first. Equal values share the better place. */
export function rankIn(value: number, values: number[]): Rank | null {
  if (values.length === 0) return null;
  const rank = values.filter((v) => v > value).length + 1;
  return { rank, total: values.length, topPercent: Math.max(1, Math.ceil((100 * rank) / values.length)) };
}
