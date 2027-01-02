import "server-only";
import { and, count, eq, isNotNull, ne, sql, sum } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import { shopItems, shopOrders, users } from "@/lib/db/schema";
import { pictureSource } from "@/lib/picture-src";
import { SHOP, applyEdits, findShopItem, type ShopEdit, type ShopItem, type ShopPicture, type ShopSection } from "@/lib/shop";

// The shop as people see it: the list in shop.ts with what admins changed on
// /admin/items on top. Costs, vendors and staff notes never leave this file,
// except through listAdminItems.

type Row = typeof shopItems.$inferSelect;

function photo(url: string | null): ShopPicture | null {
  const source = pictureSource(url);
  return source && { kind: "photo", ...source };
}

const toEdit = (row: Row): ShopEdit => ({
  key: row.key,
  section: row.section,
  name: row.name,
  blurb: row.blurb,
  note: row.note,
  ask: row.ask,
  fuel: row.fuel,
  picture: photo(row.photo),
  digital: row.digital,
  hidden: row.hidden,
});

async function readEdits(): Promise<ShopEdit[]> {
  const db = await getDb();
  return (await db.select().from(shopItems).orderBy(shopItems.updatedAt, shopItems.key)).map(toEdit);
}

// The shop is our busiest page and changes a few times a day. Saving empties
// this, so the time only matters if there's ever a second server.
const KEEP_MS = 15_000;
const g = globalThis as unknown as { __throttleShop?: { at: number; edits: Promise<ShopEdit[]> } };

function cachedEdits(): Promise<ShopEdit[]> {
  if (!g.__throttleShop || Date.now() - g.__throttleShop.at > KEEP_MS) {
    const edits = readEdits();
    const entry = { at: Date.now(), edits };
    g.__throttleShop = entry;
    edits.catch(() => {
      if (g.__throttleShop === entry) g.__throttleShop = undefined;
    });
  }
  return g.__throttleShop.edits;
}

/** What's on the shelves, for showing. Call it under <Suspense>, after something from the request. */
export async function getShop(): Promise<ShopSection[]> {
  return applyEdits(await cachedEdits());
}

/** An item someone wants to order. Always fresh, and never a hidden one. */
export async function findForSale(key: string | null | undefined): Promise<ShopItem | undefined> {
  return findShopItem(applyEdits(await readEdits()), key);
}

/** Looks up items people already ordered, so hidden ones are found too. */
export async function orderedItems(): Promise<(key: string) => ShopItem | undefined> {
  const sections = applyEdits(await cachedEdits(), { withHidden: true });
  return (key) => findShopItem(sections, key);
}

// ---- For admins -----------------------------------------------------------------

/** How we get it to them. Grants and things we send ourselves have no vendor. */
export type ItemKind = "buy" | "digital" | "self" | "grant";

export type AdminItem = {
  key: string;
  sectionId: string;
  sectionName: string;
  /** With the version, like "Blåhaj (Small)". */
  title: string;
  kind: ItemKind;
  /** As the shop shows it now. */
  now: { name: string; blurb: string; note: string; ask: string; fuel: number; picture: ShopPicture };
  /** As shop.ts has it, to go back to. Null for items added on the site. */
  original: { name: string; blurb: string; note: string; ask: string; fuel: number } | null;
  hasOwnPhoto: boolean;
  /** A version can't ask its own question. */
  isVersion: boolean;
  hidden: boolean;
  /** Cents. A grant costs its face value, which can't be changed. Null if nobody filled it in. */
  costCents: number | null;
  shippingCents: number | null;
  vendor: string;
  vendorUrl: string;
  staffNote: string;
  /** Send this back when saving. 0 if it was never saved. */
  version: number;
  updatedAt: Date | null;
  updatedBy: string | null;
  /** What we really paid, over the orders where we wrote it down. */
  paid: { orders: number; averageCents: number } | null;
};

const words = (item: ShopItem) => ({
  name: item.name,
  blurb: item.blurb,
  note: item.note ?? "",
  ask: item.ask ?? "",
  fuel: item.fuel,
});

const kindOf = (item: ShopItem): ItemKind =>
  item.grant ? "grant" : item.digital ? "digital" : item.buy === false ? "self" : "buy";

/** Every item and version on its own line, hidden ones too, in the shop's order. */
export async function listAdminItems(): Promise<AdminItem[]> {
  const db = await getDb();
  const [rows, paidRows] = await Promise.all([
    db
      .select({ row: shopItems, by: displayNameSql<string | null>(users) })
      .from(shopItems)
      .leftJoin(users, eq(shopItems.updatedById, users.id))
      .orderBy(shopItems.updatedAt, shopItems.key),
    db
      .select({ key: shopOrders.itemId, orders: count(), cents: sum(shopOrders.costCents) })
      .from(shopOrders)
      .where(and(isNotNull(shopOrders.costCents), ne(shopOrders.status, "cancelled")))
      .groupBy(shopOrders.itemId),
  ]);
  const byKey = new Map(rows.map((r) => [r.row.key, r]));
  const paidFor = new Map(paidRows.map((p) => [p.key, p]));
  const sections = applyEdits(rows.map((r) => toEdit(r.row)), { withHidden: true });

  return sections.flatMap((section) =>
    section.items.flatMap((item) =>
      (item.options ?? [null]).map((option, at): AdminItem => {
        const isVersion = at > 0;
        const key = isVersion ? `${item.id}:${option?.id}` : item.id;
        const now = findShopItem(sections, key) ?? item;
        const original = findShopItem(SHOP, key);
        const saved = byKey.get(key);
        const row = saved?.row;
        const paid = paidFor.get(key);
        return {
          key,
          sectionId: section.id,
          sectionName: section.name,
          title: option ? `${item.name} (${option.label})` : item.name,
          kind: kindOf(item),
          // A grant found by its key has its amount in the name. The shop lists it without.
          now: { ...words(item.grant ? item : now), picture: now.picture },
          original: original ? words(item.grant ? (SHOP.flatMap((s) => s.items).find((i) => i.id === key) ?? original) : original) : null,
          hasOwnPhoto: Boolean(row?.photo),
          isVersion,
          hidden: row?.hidden ?? false,
          costCents: item.grant ? item.grant * 100 : (row?.costCents ?? null),
          shippingCents: item.grant ? 0 : (row?.shippingCents ?? null),
          vendor: row?.vendor ?? "",
          vendorUrl: row?.vendorUrl ?? "",
          staffNote: row?.staffNote ?? "",
          version: row?.version ?? 0,
          updatedAt: row?.updatedAt ?? null,
          updatedBy: row?.updatedAt ? (saved?.by ?? null) : null,
          paid: paid ? { orders: paid.orders, averageCents: Math.round(Number(paid.cents) / paid.orders) } : null,
        };
      }),
    ),
  );
}

/** Where we usually buy an item, for the fulfilment page. */
export async function usualShop(
  key: string,
): Promise<{ vendor: string; url: string; costCents: number | null; shippingCents: number | null } | null> {
  const db = await getDb();
  const [row] = await db.select().from(shopItems).where(eq(shopItems.key, key));
  if (!row?.vendorUrl) return null;
  const { vendor, vendorUrl, costCents, shippingCents } = row;
  return { vendor: vendor || new URL(vendorUrl).hostname.replace(/^www\./, ""), url: vendorUrl, costCents, shippingCents };
}

type Saved = Pick<
  typeof shopItems.$inferInsert,
  "name" | "blurb" | "note" | "ask" | "fuel" | "photo" | "hidden" | "costCents" | "shippingCents" | "vendor" | "vendorUrl" | "staffNote"
>;

/** What changed, for the activity log. */
function changes(before: Row | undefined, after: Saved): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(after).flatMap(([field, value]) => {
      const was = before?.[field as keyof Saved] ?? (field === "hidden" ? false : null);
      return was === (value ?? null) ? [] : [[field, [was, value ?? null]]];
    }),
  );
}

/** False if someone else saved it since `version` was read. */
export async function saveItem(key: string, version: number, values: Saved, adminId: string): Promise<boolean> {
  const db = await getDb();
  const ok = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(shopItems).where(eq(shopItems.key, key));
    const stamp = { updatedById: adminId, updatedAt: new Date() };
    const saved =
      version === 0
        ? await tx.insert(shopItems).values({ key, ...values, ...stamp }).onConflictDoNothing().returning({ key: shopItems.key })
        : await tx
            .update(shopItems)
            .set({ ...values, ...stamp, version: sql`${shopItems.version} + 1` })
            .where(and(eq(shopItems.key, key), eq(shopItems.version, version)))
            .returning({ key: shopItems.key });
    if (saved.length === 0) return false;
    await logAudit(adminId, "item.updated", "item", key, changes(before, values), tx);
    return true;
  });
  g.__throttleShop = undefined;
  return ok;
}

/** False if there's an item with this key already. */
export async function addItem(
  item: Saved & { key: string; section: string; digital: boolean },
  adminId: string,
): Promise<boolean> {
  if (findShopItem(SHOP, item.key)) return false;
  const db = await getDb();
  const ok = await db.transaction(async (tx) => {
    const added = await tx
      .insert(shopItems)
      .values({ ...item, updatedById: adminId, updatedAt: new Date() })
      .onConflictDoNothing()
      .returning({ key: shopItems.key });
    if (added.length === 0) return false;
    await logAudit(adminId, "item.added", "item", item.key, { name: item.name, fuel: item.fuel }, tx);
    return true;
  });
  g.__throttleShop = undefined;
  return ok;
}
