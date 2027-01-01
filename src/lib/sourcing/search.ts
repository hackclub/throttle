import "server-only";
import { createHash } from "node:crypto";
import { SearchError } from "./api";
import { readPages, type Row } from "./extract";
import { lookUp } from "./lookup";
import { findPages, type Page, type Wanted } from "./pages";
import { priceAppears, priceIsSensible, saysFreeShipping, toUsdCents, type Rates } from "./prices";
import { usdRates } from "./rates";
import { knownShop, scoreSeller, siteDomain } from "./trust";
import { MIN_TRUST, pickOptions, totalCents, type SellerOption } from "./types";

const TOTAL_TIMEOUT_MS = 90_000;
const MAX_OPTIONS = 8;
const MAX_LOOKUPS = 4;
const MAX_SHIPPING_CENTS = 500_000;

type Found = Omit<SellerOption, "trust">;

/** What we keep of one page, or null if it doesn't hold up. */
function check(page: Page, row: Row, fuel: number, rates: Rates | null): Found | "no_rate" | null {
  const { amount, currency } = row;
  if (!row.match || !amount || !currency || !priceAppears(amount, page.text, currency)) return null;
  const itemCents = toUsdCents(amount, currency, rates);
  if (itemCents === null) return "no_rate";
  if (!priceIsSensible(itemCents, fuel)) return null;

  let shippingCents: number | null = null;
  const shipping = row.shippingAmount;
  const shippingIn = row.shippingCurrency ?? currency;
  if (shipping === 0 && saysFreeShipping(page.text)) shippingCents = 0;
  else if (shipping && priceAppears(shipping, page.text, shippingIn)) {
    const cents = toUsdCents(shipping, shippingIn, rates);
    if (cents !== null && cents <= MAX_SHIPPING_CENTS) shippingCents = cents;
  }

  return {
    id: createHash("sha256").update(page.url).digest("hex").slice(0, 16),
    url: page.url,
    seller: knownShop(page.host)?.name ?? row.seller ?? page.host,
    domain: page.host,
    title: row.title ?? (page.title.slice(0, 140) || page.host),
    // The page's own writing of it, as long as it says the number we checked.
    listedPrice: row.price && priceAppears(amount, row.price, currency) ? row.price : `${currency} ${amount}`,
    itemCents,
    shippingCents,
    shipsToCountry: row.shipsToCountry,
    delivery: row.delivery,
    inStock: row.inStock ?? null,
    warning: row.warning,
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Looks up the cheapest few shops we don't know, then scores every seller. */
async function addTrust(found: Found[], signal: AbortSignal): Promise<SellerOption[]> {
  const unknown = [...found]
    .sort((a, b) => a.itemCents - b.itemCents)
    .filter((o) => !knownShop(o.domain))
    .map((o) => siteDomain(o.domain));
  const facts = new Map(
    await Promise.all(
      [...new Set(unknown)].slice(0, MAX_LOOKUPS).map(async (d) => [d, await lookUp(d, signal)] as const),
    ),
  );
  return found.map((o) => {
    const others = found.filter((x) => x.domain !== o.domain).map((x) => x.itemCents);
    const farBelow = others.length >= 2 && o.itemCents < median(others) * 0.6;
    return { ...o, trust: scoreSeller({ host: o.domain, farBelow, ...facts.get(siteDomain(o.domain)) }) };
  });
}

/** The picks first, then ones that can be bought from someone trusted, cheapest first. */
function sortOptions(options: SellerOption[]): SellerOption[] {
  const picks = pickOptions(options);
  const first = [picks.best, picks.trusted, picks.cheapest];
  const rank = (o: SellerOption) => {
    const at = first.findIndex((p) => p?.id === o.id);
    if (at >= 0) return at;
    if (o.shipsToCountry === "no" || o.inStock === false) return 5;
    return o.trust.score >= MIN_TRUST ? 3 : 4;
  };
  return [...options].sort((a, b) => rank(a) - rank(b) || totalCents(a) - totalCents(b));
}

/** Searches, reads and checks. Throws when it couldn't, and gives [] when there's nothing. */
export async function searchSellers(wanted: Wanted, country: string, fuel: number): Promise<SellerOption[]> {
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  const pages = await findPages(wanted, country, signal);
  if (pages.length === 0) return [];
  const [read, rates] = await Promise.all([readPages(wanted, country, pages, signal), usdRates(signal)]);

  const checked = read.map(({ page, row }) => check(page, row, fuel, rates));
  const found = checked.filter((o): o is Found => o !== null && o !== "no_rate");
  // Only other currencies, and no way to tell what they come to.
  if (found.length === 0 && checked.includes("no_rate")) throw new SearchError("unavailable");
  return sortOptions(await addTrust(found, signal)).slice(0, MAX_OPTIONS);
}
