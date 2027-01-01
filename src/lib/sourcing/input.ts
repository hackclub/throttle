// What admins type when marking an order. Strict, so a typo is an error and not a number.

const MAX_CENTS = 500_000;
const MAX_LINK_CHARS = 2_000;

/** "24.90", "$24.90" or "1,299" as cents. Null if it isn't an amount over $0 and up to $5,000. */
export function parseDollars(text: string): number | null {
  const match = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1].replace(/,/g, "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
}

/** Null if left empty, false if it isn't a usable https link. */
export function parseLink(text: string): string | null | false {
  const value = text.trim();
  if (!value) return null;
  if (value.length > MAX_LINK_CHARS || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    // No user:password@, which only hides where a link really goes.
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) return false;
    return url.href.length <= MAX_LINK_CHARS ? url.href : false;
  } catch {
    return false;
  }
}
