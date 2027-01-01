import "server-only";
import { webSearch } from "./api";
import { reviewsFrom, onSharedHost, type Reviews } from "./trust";

// Facts about a shop we don't know: how old its domain is and what people say.

const TIMEOUT_MS = 8_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const ages = new Map<string, { at: number; registered: number }>();
const ratings = new Map<string, { at: number; reviews: Reviews | null }>();

const fresh = <T extends { at: number }>(entry: T | undefined) =>
  entry && Date.now() - entry.at < DAY_MS ? entry : undefined;

/** Days since it was registered, from RDAP. Null if that couldn't be found. */
async function ageDays(domain: string, signal: AbortSignal): Promise<number | null> {
  if (onSharedHost(domain)) return null;
  let entry = fresh(ages.get(domain));
  if (!entry) {
    try {
      const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
        headers: { accept: "application/rdap+json" },
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { events?: { eventAction?: string; eventDate?: string }[] };
      const registered = Date.parse(body.events?.find((e) => e.eventAction === "registration")?.eventDate ?? "");
      if (Number.isNaN(registered)) return null;
      entry = { at: Date.now(), registered };
      ages.set(domain, entry);
    } catch {
      return null;
    }
  }
  return Math.floor((Date.now() - entry.registered) / DAY_MS);
}

async function reviewsOf(domain: string, signal: AbortSignal): Promise<Reviews | null> {
  const cached = fresh(ratings.get(domain));
  if (cached) return cached.reviews;
  try {
    const results = await webSearch(
      { query: `${domain} reviews`, type: "auto", numResults: 6, contents: { text: { maxCharacters: 1_500 } } },
      AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    );
    const reviews = reviewsFrom(
      domain,
      results.map((r) => ({ url: r.url, text: `${r.title ?? ""}\n${r.text ?? ""}` })),
    );
    ratings.set(domain, { at: Date.now(), reviews });
    return reviews;
  } catch {
    return null;
  }
}

export async function lookUp(domain: string, signal: AbortSignal) {
  const [age, reviews] = await Promise.all([ageDays(domain, signal), reviewsOf(domain, signal)]);
  return { ageDays: age, reviews };
}
