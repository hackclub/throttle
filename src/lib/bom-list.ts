// The parts list a maker keeps on the site, and the files they can copy from it.
// No server-only imports here: the editor uses it too.
import { lineCents, type BomRow } from "@/lib/bom";
import { formatUSD, parseUSDCents } from "@/lib/tiers";

export const MAX_BOM_ROWS = 200;
export const MAX_PART_CHARS = 200;
export const MAX_LINK_CHARS = 2000;
const MAX_QTY = 100_000;

/** A row as typed into the editor. */
export type BomDraft = { part: string; qty: string; price: string; link: string };

export const EMPTY_DRAFT: BomDraft = { part: "", qty: "1", price: "", link: "" };

/** A row nobody has filled in. A new one starts with a quantity of 1. */
export function isEmptyDraft(d: BomDraft): boolean {
  return !d.part.trim() && !d.price.trim() && !d.link.trim() && ["", "1"].includes(d.qty.trim());
}

export function toDraft(row: BomRow): BomDraft {
  return { part: row.part, qty: String(row.qty), price: dollars(row.unitPriceCents), link: row.link ?? "" };
}

/** The row to save, or what's wrong with it. */
export function readDraft(d: BomDraft): { row: BomRow } | { error: string } {
  const part = d.part.trim();
  if (!part) return { error: "Name the part." };
  if (part.length > MAX_PART_CHARS) return { error: `Keep the part name under ${MAX_PART_CHARS} characters.` };

  const qty = Number(d.qty.trim());
  if (!/^\d+$/.test(d.qty.trim()) || qty < 1 || qty > MAX_QTY) {
    return { error: "Quantity is a whole number, at least 1." };
  }

  const unitPriceCents = parseUSDCents(d.price);
  if (unitPriceCents === null) return { error: "Add a price in dollars, like 12.50. Use 0 if it's free." };

  let link: string | null = null;
  const typed = d.link.trim();
  if (typed) {
    const url = URL.canParse(typed) ? new URL(typed) : null;
    if (url?.protocol !== "https:" && url?.protocol !== "http:") {
      return { error: "Links start with https:// or http://." };
    }
    link = url.href;
    if (link.length > MAX_LINK_CHARS) return { error: "That link is too long." };
  }
  return { row: { part, qty, unitPriceCents, link } };
}

export const totalCents = (rows: BomRow[]) => rows.reduce((sum, r) => sum + lineCents(r), 0);

const dollars = (cents: number) => (cents / 100).toFixed(2);

const csvField = (value: string) => (/[",\r\n]|^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export function bomCsv(rows: BomRow[]): string {
  const lines = rows.map((r) =>
    [r.part, String(r.qty), dollars(r.unitPriceCents), r.link ?? ""].map(csvField).join(","),
  );
  return `${["part,qty,unit_price,link", ...lines].join("\n")}\n`;
}

const tableText = (value: string) => value.replace(/[\r\n]+/g, " ").replace(/[\\`*_[\]<>|~&]/g, "\\$&");

// These would end the link or the table cell early.
const tableLink = (url: string) =>
  url.replace(/[()|\\]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function bomTable(rows: BomRow[]): string {
  const lines = rows.map((r) => {
    const part = r.link ? `[${tableText(r.part)}](${tableLink(r.link)})` : tableText(r.part);
    return `| ${part} | ${r.qty} | ${formatUSD(r.unitPriceCents)} | ${formatUSD(lineCents(r))} |`;
  });
  return `${[
    "| Part | Qty | Price each | Total |",
    "| --- | ---: | ---: | ---: |",
    ...lines,
    `| **Total** | | | **${formatUSD(totalCents(rows))}** |`,
  ].join("\n")}\n`;
}
