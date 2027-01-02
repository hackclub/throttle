import "server-only";
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lt, ne, sql, sum } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { ShippingAddress } from "@/app/(workspace)/shop/form-state";
import { openAddress, sealAddress } from "@/lib/address";
import { PAGE_SIZE, paged, type Paged } from "@/lib/admin";
import { logAudit } from "@/lib/audit";
import { getDb, type Db } from "@/lib/db";
import { isBannedSql } from "@/lib/db/bans";
import { displayNameSql } from "@/lib/db/names";
import { orderSourcing, shopOrders, users, type ShopOrder } from "@/lib/db/schema";
import { goalKey, type ShopItem } from "@/lib/shop";
import { orderedItems } from "@/lib/shop-items";
import { countryCode } from "@/lib/sourcing/country";
import type { Sourcing } from "@/lib/sourcing/types";

class NotEnoughFuel extends Error {}

/**
 * Takes the fuel and saves the order, or does neither. The fuel comes off only
 * if there's enough at that moment, so ordering twice at once can't overspend,
 * and sending the same form twice returns the order it already made.
 */
export async function placeOrder(input: {
  userId: string;
  item: ShopItem;
  address: ShippingAddress | null;
  note: string;
  requestKey: string;
}): Promise<{ orderId: string; isNew: boolean } | "not_enough_fuel"> {
  const { userId, item, address, note, requestKey } = input;
  const db = await getDb();
  try {
    return await db.transaction(async (tx) => {
      const [order] = await tx
        .insert(shopOrders)
        .values({
          userId,
          // With the version, so the order keeps the right photo. A grant's size is in its name.
          itemId: item.option ? goalKey(item) : item.id,
          itemName: item.name,
          fuel: item.fuel,
          makerNote: note || null,
          address: address && sealAddress(address),
          requestKey,
        })
        .onConflictDoNothing({ target: [shopOrders.userId, shopOrders.requestKey] })
        .returning({ id: shopOrders.id });
      if (!order) {
        const [same] = await tx
          .select({ id: shopOrders.id })
          .from(shopOrders)
          .where(and(eq(shopOrders.userId, userId), eq(shopOrders.requestKey, requestKey)));
        return { orderId: same.id, isNew: false };
      }

      const paid = await tx
        .update(users)
        .set({ fuel: sql`${users.fuel} - ${item.fuel}` })
        .where(and(eq(users.id, userId), gte(users.fuel, item.fuel)))
        .returning({ id: users.id });
      if (paid.length === 0) throw new NotEnoughFuel(); // undoes the order

      await logAudit(userId, "order.placed", "order", order.id, { item: item.name, fuel: item.fuel }, tx);
      return { orderId: order.id, isNew: true };
    });
  } catch (err) {
    if (err instanceof NotEnoughFuel) return "not_enough_fuel";
    throw err;
  }
}

/** Marks a pending order as fulfilled. False if someone already handled it. */
export async function fulfilOrder(orderId: string, adminId: string, note: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx
      .update(shopOrders)
      .set({ status: "fulfilled", staffNote: note || null, handledById: adminId, handledAt: new Date() })
      .where(and(eq(shopOrders.id, orderId), eq(shopOrders.status, "pending")))
      .returning();
    if (!order) return false;
    await logAudit(adminId, "order.fulfilled", "order", orderId, { item: order.itemName }, tx);
    return true;
  });
}

/**
 * Puts a fulfilled order back on the list, for when the button was a mistake.
 * One we bought goes back to "ordered". A grant goes back to "pending".
 */
export async function reopenOrder(orderId: string, adminId: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const unhandled = { handledById: null, handledAt: null };
    const bought = await step(tx, and(isFulfilled(orderId), isNotNull(shopOrders.orderedAt)), {
      status: "ordered",
      ...unhandled,
    });
    const order =
      bought ?? (await step(tx, isFulfilled(orderId), { status: "pending", staffNote: null, ...unhandled, ...NOT_ORDERED }));
    if (!order) return false;
    await logAudit(adminId, "order.reopened", "order", orderId, { item: order.itemName, to: order.status }, tx);
    return true;
  });
}

// ---- Buying it ----------------------------------------------------------------

// Every step is one update guarded by the status it starts from, so of two admins
// (or a double click) only the first gets a row back.

async function step(
  tx: Db,
  where: ReturnType<typeof and>,
  set: Partial<typeof shopOrders.$inferInsert>,
): Promise<ShopOrder | undefined> {
  const [order] = await tx.update(shopOrders).set(set).where(where).returning();
  return order;
}

const isPending = (id: string) => and(eq(shopOrders.id, id), eq(shopOrders.status, "pending"));
const isOrdered = (id: string) => and(eq(shopOrders.id, id), eq(shopOrders.status, "ordered"));
const isFulfilled = (id: string) => and(eq(shopOrders.id, id), eq(shopOrders.status, "fulfilled"));

const NOT_ORDERED = {
  orderedAt: null,
  orderedById: null,
  via: null,
  seller: null,
  sellerUrl: null,
  costCents: null,
  trackingUrl: null,
  buyingById: null,
  buyingAt: null,
} as const;

/** Records who opened a seller's page, so the others can see someone is on it. */
export async function startBuying(orderId: string, adminId: string): Promise<boolean> {
  const db = await getDb();
  const order = await step(db, isPending(orderId), { buyingById: adminId, buyingAt: new Date() });
  return Boolean(order);
}

export type Purchase = {
  costCents: number;
  seller: string;
  sellerUrl: string | null;
  trackingUrl: string | null;
  note: string;
};

/** We bought it. Only for things that get shipped. False if someone got there first. */
export async function orderFromSeller(orderId: string, adminId: string, purchase: Purchase): Promise<boolean> {
  const db = await getDb();
  const { costCents, seller, sellerUrl, trackingUrl, note } = purchase;
  return db.transaction(async (tx) => {
    const order = await step(tx, and(isPending(orderId), isNotNull(shopOrders.address)), {
      status: "ordered",
      orderedAt: new Date(),
      orderedById: adminId,
      via: "seller",
      seller: seller || null,
      sellerUrl,
      costCents,
      trackingUrl,
      staffNote: note || null,
    });
    if (!order) return false;
    await logAudit(adminId, "order.ordered", "order", orderId, { item: order.itemName, cost: costCents }, tx);
    return true;
  });
}

/** Sent the money as an HCB grant, so they buy it themselves. Nothing more for us to do. */
export async function sendOrderGrant(
  orderId: string,
  adminId: string,
  grant: { costCents: number; note: string },
): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const order = await step(tx, and(isPending(orderId), isNotNull(shopOrders.address)), {
      status: "fulfilled",
      via: "grant",
      costCents: grant.costCents,
      staffNote: grant.note || null,
      handledById: adminId,
      handledAt: new Date(),
    });
    if (!order) return false;
    await logAudit(adminId, "order.grant_sent", "order", orderId, { item: order.itemName, cost: grant.costCents }, tx);
    return true;
  });
}

/** "first" when there was no link before, which is when the maker hears about it. */
export async function setTracking(orderId: string, adminId: string, trackingUrl: string): Promise<"first" | "changed" | false> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const first = await step(tx, and(isOrdered(orderId), isNull(shopOrders.trackingUrl)), { trackingUrl });
    const order = first ?? (await step(tx, and(isOrdered(orderId), ne(shopOrders.trackingUrl, trackingUrl)), { trackingUrl }));
    if (!order) {
      // Saving the same link twice is fine, it just changes nothing.
      const [same] = await tx.select({ id: shopOrders.id }).from(shopOrders).where(isOrdered(orderId));
      return same ? "changed" : false;
    }
    await logAudit(adminId, "order.tracking", "order", orderId, { item: order.itemName }, tx);
    return first ? "first" : "changed";
  });
}

/** It arrived. Pass `ownerId` when the maker says so, so they can only do it for their own. */
export async function deliverOrder(orderId: string, actorId: string, opts: { ownerId?: string } = {}): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const order = await step(
      tx,
      and(isOrdered(orderId), opts.ownerId ? eq(shopOrders.userId, opts.ownerId) : undefined),
      { status: "fulfilled", handledById: actorId, handledAt: new Date() },
    );
    if (!order) return false;
    await logAudit(actorId, "order.delivered", "order", orderId, { item: order.itemName }, tx);
    return true;
  });
}

/** Back to the list of things to order, for when we didn't buy it after all. */
export async function undoOrder(orderId: string, adminId: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const order = await step(tx, isOrdered(orderId), { status: "pending", staffNote: null, ...NOT_ORDERED });
    if (!order) return false;
    await logAudit(adminId, "order.reopened", "order", orderId, { item: order.itemName, to: "pending" }, tx);
    return true;
  });
}

/**
 * Cancels a pending order, gives the fuel back and drops the address. Pass
 * `ownerId` when a maker is cancelling, so they can only cancel their own.
 */
export async function cancelOrder(
  orderId: string,
  actorId: string,
  opts: { note?: string; ownerId?: string } = {},
): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx
      .update(shopOrders)
      .set({
        status: "cancelled",
        address: null,
        staffNote: opts.note || null,
        handledById: actorId,
        handledAt: new Date(),
      })
      .where(
        and(
          eq(shopOrders.id, orderId),
          eq(shopOrders.status, "pending"),
          opts.ownerId ? eq(shopOrders.userId, opts.ownerId) : undefined,
        ),
      )
      .returning();
    if (!order) return false;
    await tx
      .update(users)
      .set({ fuel: sql`${users.fuel} + ${order.fuel}` })
      .where(eq(users.id, order.userId));
    await logAudit(actorId, "order.cancelled", "order", orderId, { item: order.itemName, refund: order.fuel }, tx);
    return true;
  });
}

/**
 * Removes an order that shouldn't have existed, like a test, and gives its fuel
 * back unless cancelling already did. A pending one has to be cancelled first.
 */
export async function deleteOrder(orderId: string, adminId: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx
      .delete(shopOrders)
      .where(and(eq(shopOrders.id, orderId), ne(shopOrders.status, "pending")))
      .returning();
    if (!order) return false;
    const refund = order.status === "cancelled" ? 0 : order.fuel;
    if (refund > 0) {
      await tx
        .update(users)
        .set({ fuel: sql`${users.fuel} + ${refund}` })
        .where(eq(users.id, order.userId));
    }
    await logAudit(adminId, "order.deleted", "order", orderId, { item: order.itemName, refund }, tx);
    return true;
  });
}

// ---- Reading ------------------------------------------------------------------

export type OwnOrder = Pick<
  ShopOrder,
  | "id"
  | "userId"
  | "itemId"
  | "itemName"
  | "fuel"
  | "makerNote"
  | "status"
  | "staffNote"
  | "handledAt"
  | "createdAt"
  | "orderedAt"
  | "seller"
  | "trackingUrl"
>;

export async function listOrdersForUser(userId: string): Promise<OwnOrder[]> {
  const db = await getDb();
  return db
    .select({
      id: shopOrders.id,
      userId: shopOrders.userId,
      itemId: shopOrders.itemId,
      itemName: shopOrders.itemName,
      fuel: shopOrders.fuel,
      makerNote: shopOrders.makerNote,
      status: shopOrders.status,
      staffNote: shopOrders.staffNote,
      handledAt: shopOrders.handledAt,
      createdAt: shopOrders.createdAt,
      orderedAt: shopOrders.orderedAt,
      seller: shopOrders.seller,
      trackingUrl: shopOrders.trackingUrl,
    })
    .from(shopOrders)
    .where(eq(shopOrders.userId, userId))
    .orderBy(desc(shopOrders.createdAt), desc(shopOrders.id));
}

/** Where their last order went, so they don't have to type it again. */
export async function lastAddress(userId: string): Promise<ShippingAddress | null> {
  const db = await getDb();
  const [row] = await db
    .select({ address: shopOrders.address })
    .from(shopOrders)
    .where(and(eq(shopOrders.userId, userId), isNotNull(shopOrders.address)))
    .orderBy(desc(shopOrders.createdAt))
    .limit(1);
  return openAddress(row?.address);
}

export async function countOrdersToFulfil(): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(shopOrders).where(eq(shopOrders.status, "pending"));
  return row?.n ?? 0;
}

export const ORDER_FILTERS = [
  { key: "pending", label: "To order" },
  { key: "ordered", label: "On the way" },
  { key: "fulfilled", label: "Done" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number]["key"];

export function parseOrderFilter(value: string | string[] | undefined): OrderFilter {
  const v = Array.isArray(value) ? value[0] : value;
  return ORDER_FILTERS.find((f) => f.key === v)?.key ?? "pending";
}

const LATE_AFTER_DAYS = 21;

/** For the numbers at the top of the panel. Late is ordered over three weeks ago. */
export async function countOrders(): Promise<{ pending: number; ordered: number; late: number }> {
  const db = await getDb();
  const lateBefore = new Date(Date.now() - LATE_AFTER_DAYS * 24 * 60 * 60 * 1000);
  const n = async (where: ReturnType<typeof and>) => {
    const [row] = await db.select({ n: count() }).from(shopOrders).where(where);
    return row?.n ?? 0;
  };
  const [pending, ordered, late] = await Promise.all([
    n(eq(shopOrders.status, "pending")),
    n(eq(shopOrders.status, "ordered")),
    n(and(eq(shopOrders.status, "ordered"), lt(shopOrders.orderedAt, lateBefore))),
  ]);
  return { pending, ordered, late };
}

/** What we've really paid, and the fuel it was for. */
export async function spendSummary(): Promise<{ orders: number; costCents: number; fuel: number }> {
  const db = await getDb();
  const [row] = await db
    .select({ orders: count(), costCents: sum(shopOrders.costCents), fuel: sum(shopOrders.fuel) })
    .from(shopOrders)
    .where(and(isNotNull(shopOrders.costCents), ne(shopOrders.status, "cancelled")));
  return { orders: row?.orders ?? 0, costCents: Number(row?.costCents ?? 0), fuel: Number(row?.fuel ?? 0) };
}

const handler = alias(users, "handler");
const orderer = alias(users, "orderer");
const buyer = alias(users, "buyer");

export type AdminOrder = Omit<
  ShopOrder,
  "address" | "requestKey" | "handledById" | "userId" | "orderedById"
> & {
  /** "unreadable" if it was saved under an older HCA_CLIENT_SECRET. */
  address: ShippingAddress | "unreadable" | null;
  makerName: string;
  makerLegalName: string;
  makerEmail: string;
  makerSlackId: string | null;
  makerNumber: number;
  makerBanned: boolean;
  handledBy: string | null;
  orderedBy: string | null;
  buyingBy: string | null;
  sourcing: Sourcing | null;
  /** What they ordered, hidden or not. Null if the shop no longer has it at all. */
  item: ShopItem | null;
  /** From the country they typed. Null if we couldn't tell. */
  countryCode: string | null;
};

/** A search this old was cut off, by a restart say, and will never finish. */
const STUCK_MS = 3 * 60 * 1000;

function toSourcing(row: typeof orderSourcing.$inferSelect | null): Sourcing | null {
  if (!row) return null;
  const { status, country, options, problem, startedAt, finishedAt } = row;
  if (status === "searching" && Date.now() - startedAt.getTime() > STUCK_MS) {
    return { status: "failed", country, options, problem: "timeout", startedAt, finishedAt };
  }
  return { status, country, options, problem, startedAt, finishedAt };
}

async function adminOrders(
  where: ReturnType<typeof and>,
  opts: { oldestFirst: boolean; by?: "orderedAt"; limit: number; offset: number },
): Promise<AdminOrder[]> {
  const db = await getDb();
  const direction = opts.oldestFirst ? asc : desc;
  const query = db
    .select({
      id: shopOrders.id,
      itemId: shopOrders.itemId,
      itemName: shopOrders.itemName,
      fuel: shopOrders.fuel,
      makerNote: shopOrders.makerNote,
      sealed: shopOrders.address,
      status: shopOrders.status,
      staffNote: shopOrders.staffNote,
      handledAt: shopOrders.handledAt,
      createdAt: shopOrders.createdAt,
      orderedAt: shopOrders.orderedAt,
      via: shopOrders.via,
      seller: shopOrders.seller,
      sellerUrl: shopOrders.sellerUrl,
      costCents: shopOrders.costCents,
      trackingUrl: shopOrders.trackingUrl,
      buyingById: shopOrders.buyingById,
      buyingAt: shopOrders.buyingAt,
      makerName: displayNameSql<string>(users),
      makerLegalName: users.name,
      makerEmail: users.email,
      makerSlackId: users.slackId,
      makerNumber: users.number,
      makerBanned: isBannedSql(users.id),
      handledBy: displayNameSql<string | null>(handler),
      orderedBy: displayNameSql<string | null>(orderer),
      buyingBy: displayNameSql<string | null>(buyer),
      search: orderSourcing,
    })
    .from(shopOrders)
    .innerJoin(users, eq(shopOrders.userId, users.id))
    .leftJoin(handler, eq(shopOrders.handledById, handler.id))
    .leftJoin(orderer, eq(shopOrders.orderedById, orderer.id))
    .leftJoin(buyer, eq(shopOrders.buyingById, buyer.id))
    .leftJoin(orderSourcing, eq(orderSourcing.orderId, shopOrders.id))
    .where(where)
    .orderBy(direction(opts.by ? shopOrders.orderedAt : shopOrders.createdAt), direction(shopOrders.id))
    .limit(opts.limit)
    .offset(opts.offset);
  const [rows, find] = await Promise.all([query, orderedItems()]);
  return rows.map(({ sealed, search, ...row }) => {
    const address = sealed ? (openAddress(sealed) ?? "unreadable") : null;
    return {
      ...row,
      address,
      sourcing: toSourcing(search),
      item: find(row.itemId) ?? null,
      countryCode: address && address !== "unreadable" ? countryCode(address.country) : null,
    };
  });
}

/** Admin only: includes addresses. The oldest order waiting comes first. */
export async function listOrders(opts: { filter: OrderFilter; page: number }): Promise<Paged<AdminOrder>> {
  const db = await getDb();
  const where = opts.filter === "all" ? undefined : eq(shopOrders.status, opts.filter);
  const [rows, [totals]] = await Promise.all([
    adminOrders(where, {
      oldestFirst: opts.filter === "pending" || opts.filter === "ordered",
      by: opts.filter === "ordered" ? "orderedAt" : undefined,
      limit: PAGE_SIZE,
      offset: (opts.page - 1) * PAGE_SIZE,
    }),
    db.select({ n: count() }).from(shopOrders).where(where),
  ]);
  return paged(rows, totals?.n ?? 0, opts.page);
}

/** Admin only, like listOrders. */
export async function getAdminOrder(id: string): Promise<AdminOrder | null> {
  const [order] = await adminOrders(eq(shopOrders.id, id), { oldestFirst: true, limit: 1, offset: 0 });
  return order ?? null;
}
