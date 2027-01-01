// Our own checks on what the AI read off a page. Pure, so they can be tested.

/** Currencies written with three decimals, where "1.250" isn't a thousand. */
const THREE_DECIMALS = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);

/** "1,299.00", "1.299,00", "1 299,00", "1,29,999" or "24.9" as a number. */
function readNumber(token: string, threeDecimals: boolean): number | null {
  const text = token.replace(/[\s'’]/g, "");
  const marks = text.match(/[.,]/g) ?? [];
  let whole = text;
  let cents = "";
  if (marks.length > 0) {
    const at = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
    const last = text[at];
    const tail = text.slice(at + 1);
    const mixed = marks.some((m) => m !== last);
    const alone = marks.length === 1;
    // The last mark is the decimal point if the other kind comes before it, or it's
    // alone and doesn't look like it's marking off thousands.
    if (mixed || (alone && (tail.length !== 3 || threeDecimals))) {
      whole = text.slice(0, at);
      cents = tail;
    }
  }
  const value = Number(`${whole.replace(/[.,]/g, "")}.${cents || "0"}`);
  return Number.isFinite(value) ? value : null;
}

const NUMBER = /\d+(?:[.,'’]\d+)*/g;
/** Thousands split by spaces, which the pattern above would read as two numbers. */
const SPACED = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,3})?/g;

/** Whether the page really has this number on it. */
export function priceAppears(amount: number, text: string, currency: string): boolean {
  const threeDecimals = THREE_DECIMALS.has(currency);
  return [NUMBER, SPACED].some((pattern) =>
    (text.match(pattern) ?? []).some((token) => {
      const value = readNumber(token, threeDecimals);
      return value !== null && Math.abs(value - amount) < 0.0005;
    }),
  );
}

const FREE =
  /(?:free\s+(?:[a-z]+\s+){0,2}(?:shipping|delivery|postage)|(?:shipping|delivery|postage)\s*(?:is|:)?\s*free|free shipping)/gi;
const ONLY_SOMETIMES = /^[^.\n]{0,40}?\b(?:over|above|from|on orders|when you spend|minimum)\b/i;

/** Free shipping with no "over $50" after it. */
export function saysFreeShipping(text: string): boolean {
  return [...text.matchAll(FREE)].some((m) => !ONLY_SOMETIMES.test(text.slice(m.index + m[0].length)));
}

/** US dollars to anything else. */
export type Rates = Record<string, number>;

/** Null if we don't have a rate for it. */
export function toUsdCents(amount: number, currency: string, rates: Rates | null): number | null {
  const rate = currency === "USD" ? 1 : rates?.[currency];
  return rate && rate > 0 ? Math.round((amount / rate) * 100) : null;
}

/**
 * Whether a price could be for this item. Fuel × 45 cents is roughly what it costs
 * with shipping. Much under is likely an accessory, and shipping far away can make
 * things really expensive, so the top is generous: an admin should see that.
 */
export function priceIsSensible(itemCents: number, fuel: number): boolean {
  const expected = fuel * 45;
  return itemCents >= expected * 0.2 && itemCents <= Math.max(expected * 4, expected + 6_000);
}
