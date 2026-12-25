import "server-only";
import { and, asc, count, desc, eq, gte, isNotNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { ShippingAddress } from "@/app/(workspace)/shop/form-state";
import { openAddress, sealAddress } from "@/lib/address";
import { PAGE_SIZE, paged, type Paged } from "@/lib/admin";
import { logAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { isBannedSql } from "@/lib/db/bans";
import { displayNameSql } from "@/lib/db/names";
import { shopOrders, users, type ShopOrder } from "@/lib/db/schema";
import { goalKey, type ShopItem } from "@/lib/shop";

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

/** Puts a fulfilled order back on the list, for when the button was a mistake. */
export async function reopenOrder(orderId: string, adminId: string): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx
      .update(shopOrders)
      .set({ status: "pending", staffNote: null, handledById: null, handledAt: null })
      .where(and(eq(shopOrders.id, orderId), eq(shopOrders.status, "fulfilled")))
      .returning();
    if (!order) return false;
    await logAudit(adminId, "order.reopened", "order", orderId, { item: order.itemName }, tx);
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

export type OwnOrder = Omit<ShopOrder, "address" | "requestKey" | "handledById">;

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
  { key: "pending", label: "To fulfil" },
  { key: "fulfilled", label: "Fulfilled" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number]["key"];

export function parseOrderFilter(value: string | string[] | undefined): OrderFilter {
  const v = Array.isArray(value) ? value[0] : value;
  return ORDER_FILTERS.find((f) => f.key === v)?.key ?? "pending";
}

const handler = alias(users, "handler");

export type AdminOrder = Omit<ShopOrder, "address" | "requestKey" | "handledById" | "userId"> & {
  /** "unreadable" if it was saved under an older HCA_CLIENT_SECRET. */
  address: ShippingAddress | "unreadable" | null;
  makerName: string;
  makerLegalName: string;
  makerEmail: string;
  makerSlackId: string | null;
  makerNumber: number;
  makerBanned: boolean;
  handledBy: string | null;
};

/** Admin only: includes addresses. The oldest order waiting comes first. */
export async function listOrders(opts: { filter: OrderFilter; page: number }): Promise<Paged<AdminOrder>> {
  const db = await getDb();
  const where = opts.filter === "all" ? undefined : eq(shopOrders.status, opts.filter);
  const order = opts.filter === "pending" ? asc : desc;
  const [rows, [totals]] = await Promise.all([
    db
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
        makerName: displayNameSql<string>(users),
        makerLegalName: users.name,
        makerEmail: users.email,
        makerSlackId: users.slackId,
        makerNumber: users.number,
        makerBanned: isBannedSql(users.id),
        handledBy: displayNameSql<string | null>(handler),
      })
      .from(shopOrders)
      .innerJoin(users, eq(shopOrders.userId, users.id))
      .leftJoin(handler, eq(shopOrders.handledById, handler.id))
      .where(where)
      .orderBy(order(shopOrders.createdAt), order(shopOrders.id))
      .limit(PAGE_SIZE)
      .offset((opts.page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(shopOrders).where(where),
  ]);
  return paged(
    rows.map(({ sealed, ...row }) => ({ ...row, address: sealed ? (openAddress(sealed) ?? "unreadable") : null })),
    totals?.n ?? 0,
    opts.page,
  );
}
