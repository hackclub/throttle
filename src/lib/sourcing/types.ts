// What the seller search finds. Safe to import in client components.

export type TrustReason = { label: string; good: boolean };

export type SellerOption = {
  /** Made from the url, so it's the same after a reload. */
  id: string;
  /** Always https, and always a page the search really returned. */
  url: string;
  /** "RadioMaster" */
  seller: string;
  /** "radiomasterrc.com" */
  domain: string;
  /** The product's name on that page. */
  title: string;
  /** As the page shows it, like "€24.90". */
  listedPrice: string;
  /** US cents. */
  itemCents: number;
  /** US cents. Null when the page doesn't say. */
  shippingCents: number | null;
  shipsToCountry: "yes" | "no" | "unknown";
  /** "5 to 8 days". Null when the page doesn't say. */
  delivery: string | null;
  inStock: boolean | null;
  /** Worked out by our own code from facts, never by the AI. 0 to 100. */
  trust: { score: number; reasons: TrustReason[] };
  /** Something to look at before paying, like "sells it in packs of 2". */
  warning: string | null;
};

export type SourcingProblem =
  | "no_key"
  /** Hack Club AI's daily limit. */
  | "limit"
  | "nothing_found"
  | "unavailable"
  | "timeout";

export type Sourcing = {
  status: "searching" | "done" | "failed";
  country: string;
  options: SellerOption[];
  problem: SourcingProblem | null;
  startedAt: Date;
  finishedAt: Date | null;
};

/** Under this we never put a seller first. */
export const MIN_TRUST = 60;
/** What an hour of fuel may cost us at most. Over it, the panel warns. */
export const MAX_CENTS_PER_HOUR = 500;
const FUEL_PER_HOUR = 10;
/** What fuel is worth as a grant: $4.50 an hour. */
const GRANT_CENTS_PER_FUEL = 45;

export const orderHours = (fuel: number) => fuel / FUEL_PER_HOUR;
export const centsPerHour = (costCents: number, fuel: number) => Math.round(costCents / orderHours(fuel));
export const budgetCents = (fuel: number) => orderHours(fuel) * MAX_CENTS_PER_HOUR;
export const grantCents = (fuel: number) => fuel * GRANT_CENTS_PER_FUEL;
/** Price and shipping. Shipping counts as 0 when the page doesn't say, so show that next to it. */
export const totalCents = (o: SellerOption) => o.itemCents + (o.shippingCents ?? 0);

/** For comparing. A page that doesn't mention shipping gets a guess, or it would look cheaper than one that does. */
const likelyCents = (o: SellerOption) =>
  o.itemCents + (o.shippingCents ?? Math.max(1000, o.itemCents * 0.25)) + (o.shipsToCountry === "unknown" ? 500 : 0);

export type Pick = "best" | "trusted" | "cheapest";

const buyable = (o: SellerOption) => o.shipsToCountry !== "no" && o.inStock !== false;

/**
 * The options worth showing first: the best mix, the safest seller and the lowest
 * price. One seller can be more than one of them. Sellers that can't send it there
 * are never picked, and only "cheapest" can be one we don't trust.
 */
export function pickOptions(options: SellerOption[]): Partial<Record<Pick, SellerOption>> {
  const can = options.filter(buyable);
  const trusted = can.filter((o) => o.trust.score >= MIN_TRUST);
  const byTotal = (a: SellerOption, b: SellerOption) =>
    likelyCents(a) - likelyCents(b) || b.trust.score - a.trust.score;
  return {
    best: [...trusted].sort(byTotal)[0],
    trusted: [...trusted].sort((a, b) => b.trust.score - a.trust.score || byTotal(a, b))[0],
    cheapest: [...can].sort(byTotal)[0],
  };
}

export type Suggestion = { via: "seller" } | { via: "grant"; why: "nobody_ships" | "over_budget" };

/** Buy it ourselves, or send the money on HCB because buying it from here is silly. Null while we don't know. */
export function suggestRoute(options: SellerOption[], fuel: number): Suggestion | null {
  if (options.length === 0) return null;
  const { best } = pickOptions(options);
  if (!best) return { via: "grant", why: "nobody_ships" };
  return totalCents(best) > budgetCents(fuel) ? { via: "grant", why: "over_budget" } : { via: "seller" };
}
