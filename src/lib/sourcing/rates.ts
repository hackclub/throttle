import "server-only";
import type { Rates } from "./prices";

const URL_USD = "https://open.er-api.com/v6/latest/USD";
const DAY_MS = 24 * 60 * 60 * 1000;

let cache: { at: number; rates: Rates } | null = null;

/** Today's rates, or yesterday's if the service is down. Null if we've never had any. */
export async function usdRates(signal: AbortSignal): Promise<Rates | null> {
  if (cache && Date.now() - cache.at < DAY_MS) return cache.rates;
  try {
    const res = await fetch(URL_USD, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]) });
    const body = (await res.json()) as { result?: string; rates?: Rates };
    if (!res.ok || body.result !== "success" || !body.rates) throw new Error("bad rates");
    cache = { at: Date.now(), rates: body.rates };
  } catch {
    console.error("[sourcing] couldn't get exchange rates");
  }
  return cache?.rates ?? null;
}
