// Words, numbers and links for the fulfilment screen. No server code, so both sides can use it.
import {
  MAX_CENTS_PER_HOUR,
  centsPerHour,
  pickOptions,
  suggestRoute,
  totalCents,
  type SellerOption,
  type SourcingProblem,
} from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";

export const LATE_DAYS = 21;
const DAY = 24 * 60 * 60 * 1000;

export const isLate = (orderedAt: Date | null, now: number) =>
  !!orderedAt && now - orderedAt.getTime() > LATE_DAYS * DAY;

/** "12 min", "5 h", "3 days". */
export function waited(since: Date, now: number): string {
  const minutes = Math.max(0, Math.floor((now - since.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (60 * 24));
  return days === 1 ? "1 day" : `${days} days`;
}

export function fulfilmentHref(params: { filter?: string; page?: number; order?: string }): string {
  const search = new URLSearchParams();
  if (params.filter && params.filter !== "pending") search.set("filter", params.filter);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  if (params.order) search.set("order", params.order);
  const qs = search.toString();
  return qs ? `/admin/fulfilment?${qs}` : "/admin/fulfilment";
}

const AMAZON: Record<string, string> = {
  AE: "ae", AU: "com.au", BE: "com.be", BR: "com.br", CA: "ca", DE: "de", EG: "eg", ES: "es", FR: "fr",
  GB: "co.uk", IN: "in", IT: "it", JP: "co.jp", MX: "com.mx", NL: "nl", PL: "pl", SA: "sa", SE: "se",
  SG: "sg", TR: "com.tr",
};

/** Plain searches for when ours comes up empty. Only the item and the country go in them. */
export function searchLinks(item: string, country: string | null, countryLabel: string | null) {
  const shopping = [item, countryLabel].filter(Boolean).join(" ");
  const amazon = (country && AMAZON[country]) || "com";
  return [
    { label: "Google Shopping", url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(shopping)}` },
    { label: `Amazon.${amazon}`, url: `https://www.amazon.${amazon}/s?k=${encodeURIComponent(item)}` },
  ];
}

export function problemText(problem: SourcingProblem | null): string {
  switch (problem) {
    case "no_key":
      return "The AI key isn't set up, so we can't search. Use these links.";
    case "limit":
      return "Hack Club AI's daily limit is used up. Search again tomorrow, or use these links today.";
    case "nothing_found":
      return "We didn't find a seller for this. Try these links, or send an HCB grant instead.";
    case "timeout":
      return "The search took too long. Search again, or use these links.";
    default:
      return "The search service didn't answer. Search again in a few minutes, or use these links.";
  }
}

export const perHour = (cents: number) => `${formatUSD(cents)}/h`;

/** How one option sits against what an hour may cost. */
export function rate(option: SellerOption, fuel: number) {
  const cents = centsPerHour(totalCents(option), fuel);
  const over = cents - MAX_CENTS_PER_HOUR;
  return {
    cents,
    over: over > 0,
    gap: over > 0 ? `${formatUSD(over)} over` : over === 0 ? "right at the limit" : `${formatUSD(-over)} under`,
  };
}

/** The one line a queue row says about what's next. */
export function queueState(
  sourcing: { status: "searching" | "done" | "failed"; options: SellerOption[]; problem: SourcingProblem | null } | null,
  fuel: number,
): { text: string; warn?: boolean } {
  if (!sourcing) return { text: "Not searched yet" };
  if (sourcing.status === "searching") return { text: "Finding sellers" };
  if (sourcing.status === "failed") {
    if (sourcing.problem === "nothing_found") return { text: "No seller found", warn: true };
    if (sourcing.problem === "no_key") return { text: "Search is off", warn: true };
    return { text: "Search failed", warn: true };
  }
  const route = suggestRoute(sourcing.options, fuel);
  if (!route) return { text: "No seller found", warn: true };
  if (route.via === "grant") {
    return route.why === "over_budget" ? { text: "Over budget", warn: true } : { text: "Send a grant", warn: true };
  }
  const best = pickOptions(sourcing.options).best as SellerOption;
  return { text: `${formatUSD(totalCents(best))} · ${perHour(centsPerHour(totalCents(best), fuel))}` };
}
