import "server-only";
import { countryName } from "./country";
import { problemOf, SearchError, webSearch, type Result } from "./api";

// Finds product pages for an item that might ship to a country.

/** What we search for and show the AI. All of it is from our shop, none of it from the maker. */
export type Wanted = { name: string; version: string | null; note: string | null };

export type Page = {
  url: string;
  host: string;
  title: string;
  /** Exactly what the AI reads, and what prices are checked against. */
  text: string;
};

const PER_QUERY = 8;
const MAX_PAGES = 18;
const MAX_TEXT = 3_500;
const SEARCH_TIMEOUT_MS = 25_000;

const NOT_SHOPS = [
  "youtube.com",
  "youtu.be",
  "reddit.com",
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "pinterest.com",
  "wikipedia.org",
  "quora.com",
  "medium.com",
  "github.com",
  "discord.com",
  "rcgroups.com",
  "oscarliang.com",
  "trustpilot.com",
  "sitejabber.com",
];
const NOT_PRODUCT_PATHS = /\/(?:blogs?|forums?|threads?|news|articles?|reviews?|wiki|support|manuals?)\/|\.pdf$/i;
const TRACKING = /^(?:utm_|gclid$|fbclid$|msclkid$|srsltid$|ref$|ref_$)/i;

/** The same page however it was linked. Null if it isn't somewhere we'd buy. */
function readUrl(url: string): { key: string; host: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (u.protocol !== "https:" || u.username || u.password || !host.includes(".") || url.length > 2_000) return null;
  if (NOT_SHOPS.some((d) => host === d || host.endsWith(`.${d}`)) || NOT_PRODUCT_PATHS.test(u.pathname)) return null;
  const params = [...u.searchParams].filter(([name]) => !TRACKING.test(name)).sort();
  const query = new URLSearchParams(params).toString();
  return { key: `${host}${u.pathname.replace(/\/+$/, "")}?${query}`, host };
}

function toPage(result: Result, host: string): Page {
  const title = (result.title ?? "").slice(0, 200);
  const text = [title, ...(result.highlights ?? []), result.text ?? ""].join("\n").slice(0, MAX_TEXT);
  return { url: result.url, host, title, text };
}

/** A few searches at once. One of them failing doesn't matter if another found something. */
export async function findPages(wanted: Wanted, country: string, signal: AbortSignal): Promise<Page[]> {
  const item = [wanted.name, wanted.version && !wanted.name.includes(wanted.version) ? wanted.version : null]
    .filter(Boolean)
    .join(" ");
  const place = countryName(country);
  const queries = [`buy ${item} ships to ${place}`, `${item} official store price`, `${item} shop ${place}`];

  const settled = await Promise.allSettled(
    queries.map((query) =>
      webSearch(
        {
          query,
          type: "auto",
          numResults: PER_QUERY,
          userLocation: country,
          contents: {
            text: { maxCharacters: 2_200 },
            highlights: { query: `price, shipping to ${place}, delivery time, in stock`, maxCharacters: 1_200 },
          },
        },
        AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]),
      ),
    ),
  );

  const lists = settled.map((s) => (s.status === "fulfilled" ? s.value : []));
  const pages = new Map<string, Page>();
  // Taking turns, so each search gets a say before the list is full.
  for (let i = 0; i < PER_QUERY && pages.size < MAX_PAGES; i++) {
    for (const list of lists) {
      const result = list[i];
      const at = result && readUrl(result.url);
      if (at && !pages.has(at.key) && pages.size < MAX_PAGES) pages.set(at.key, toPage(result, at.host));
    }
  }
  if (pages.size > 0) return [...pages.values()];

  const failed = settled.flatMap((s) => (s.status === "rejected" ? [problemOf(s.reason)] : []));
  if (failed.length === 0) return [];
  throw new SearchError(failed.includes("limit") ? "limit" : failed.includes("unavailable") ? "unavailable" : "timeout");
}
