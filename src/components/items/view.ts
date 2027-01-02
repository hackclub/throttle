// Numbers and links for the shop items screen. No server code, so both sides can use it.
import { MAX_CENTS_PER_HOUR, centsPerHour } from "@/lib/sourcing/types";
import type { AdminItem } from "@/lib/shop-items";
import { formatUSD } from "@/lib/tiers";

const TARGET_CENTS_PER_FUEL = 45;

export type View = "all" | "over" | "nolink" | "hidden";
export type Sort = "shop" | "hour" | "fuel";

export const parseView = (value: string | null): View =>
  value === "over" || value === "nolink" || value === "hidden" ? value : "all";
export const parseSort = (value: string | null): Sort => (value === "hour" || value === "fuel" ? value : "shop");

export function itemsHref(params: { view: View; q: string; sort: Sort; item: string | null }): string {
  const search = new URLSearchParams();
  if (params.view !== "all") search.set("view", params.view);
  if (params.q) search.set("q", params.q);
  if (params.sort !== "shop") search.set("sort", params.sort);
  if (params.item) search.set("item", params.item);
  const qs = search.toString();
  return qs ? `/admin/items?${qs}` : "/admin/items";
}

/** The same reading of an amount as the save action, so the preview matches what's kept. */
export function parseCents(value: string): number | null {
  const clean = value
    .trim()
    .replace(/^\$\s*/, "")
    .replace(/,(?=\d{3}(?:\D|$))/g, "");
  return /^\d{1,11}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

export function parseFuel(value: string): number | null {
  const clean = value.trim().replaceAll(",", "");
  const fuel = /^\d+$/.test(clean) ? Number(clean) : 0;
  return fuel >= 1 && Number.isSafeInteger(fuel) ? fuel : null;
}

/** Null while we don't know what the item costs. Unknown shipping counts as 0, so say so next to it. */
export const totalOf = (item: Pick<AdminItem, "costCents" | "shippingCents">): number | null =>
  item.costCents === null ? null : item.costCents + (item.shippingCents ?? 0);

export const hourOf = (item: AdminItem): number | null => {
  const total = totalOf(item);
  return total === null ? null : centsPerHour(total, item.now.fuel);
};

export const isOver = (item: AdminItem) => (hourOf(item) ?? 0) > MAX_CENTS_PER_HOUR;
export const hasNoLink = (item: AdminItem) => item.kind === "buy" && !item.vendorUrl;

export function gapText(cents: number): string {
  const over = cents - MAX_CENTS_PER_HOUR;
  return over > 0 ? `${formatUSD(over)} over` : over === 0 ? "right at the limit" : `${formatUSD(-over)} under`;
}

export const suggestedFuel = (totalCents: number) =>
  Math.max(5, Math.round(totalCents / TARGET_CENTS_PER_FUEL / 5) * 5);

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Only links we're happy to put in an href. */
export function safeLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
