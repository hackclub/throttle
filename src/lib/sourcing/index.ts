import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, lt, ne, or, sql } from "drizzle-orm";
import { openAddress } from "@/lib/address";
import { getDb } from "@/lib/db";
import { orderSourcing, shopOrders } from "@/lib/db/schema";
import { findShopItem } from "@/lib/shop";
import { problemOf } from "./api";
import { COUNTRIES, countryCode } from "./country";
import type { Wanted } from "./pages";
import { searchSellers } from "./search";
import type { SellerOption, SourcingProblem } from "./types";

// Finds where to buy what someone ordered. Of the order, only the item and the
// country ever leave the site: never a name, address, email or note.

/** After this long a search counts as lost, and another can start. */
const STALE_MS = 3 * 60 * 1000;
const REUSE_MS = 24 * 60 * 60 * 1000;

export function sourcingEnabled(): boolean {
  return Boolean(process.env.HACKCLUB_AI_KEY);
}

/** The item as our shop words it. `key` is the item's id, maybe with a version. */
function wantedItem(key: string, itemName: string): Wanted {
  const item = findShopItem(key);
  if (!item) return { name: itemName, version: null, note: null };
  const picked = item.options?.find((o) => o.id === (item.option ?? item.options?.[0].id));
  return { name: item.buy || item.name, version: picked?.label ?? null, note: item.note ?? null };
}

type Outcome = { options: SellerOption[]; problem: SourcingProblem | null; finishedAt?: Date };

type Options = { force?: boolean; country?: string };

/** Looks for sellers and saves them with the order. Never throws, so it can run in after(). */
export async function findSellers(orderId: string, opts: Options = {}): Promise<void> {
  const search = await beginSearch(orderId, opts);
  await search?.();
}

/**
 * Marks the order as being searched for, and gives back the slow part to run
 * afterwards. Null when there's nothing left to do. `country` is for when we
 * couldn't tell from the address. Neither part throws.
 */
export async function beginSearch(orderId: string, opts: Options = {}): Promise<(() => Promise<void>) | null> {
  try {
    const db = await getDb();
    const [order] = await db
      .select({
        itemId: shopOrders.itemId,
        itemName: shopOrders.itemName,
        fuel: shopOrders.fuel,
        address: shopOrders.address,
        status: shopOrders.status,
      })
      .from(shopOrders)
      .where(eq(shopOrders.id, orderId));
    // Nothing to buy once it's ordered, or for grants and things with nothing to ship.
    if (!order?.address || order.status !== "pending") return null;
    const item = findShopItem(order.itemId);
    if (item?.digital || item?.grant || item?.buy === false) return null;

    const [before] = await db.select().from(orderSourcing).where(eq(orderSourcing.orderId, orderId));
    const typed = countryCode(openAddress(order.address)?.country);
    const picked = COUNTRIES.find((c) => c.code === opts.country)?.code;
    const country = typed ?? picked ?? before?.country;
    // What they typed never goes anywhere. An admin picks the country instead.
    if (!country) return null;

    const now = new Date();
    // Someone else may have just searched for the same thing.
    const [same] = opts.force
      ? []
      : await db
          .select({ options: orderSourcing.options, finishedAt: orderSourcing.finishedAt })
          .from(orderSourcing)
          .where(
            and(
              eq(orderSourcing.itemId, order.itemId),
              eq(orderSourcing.country, country),
              eq(orderSourcing.status, "done"),
              gte(orderSourcing.finishedAt, new Date(now.getTime() - REUSE_MS)),
              sql`jsonb_array_length(${orderSourcing.options}) > 0`,
            ),
          )
          .orderBy(desc(orderSourcing.finishedAt))
          .limit(1);

    // Claim the row, so two searches don't run at once, and only the newest saves.
    const runId = randomUUID();
    const claim = {
      itemId: order.itemId,
      country,
      status: "searching" as const,
      options: [],
      problem: null,
      runId,
      startedAt: now,
      finishedAt: null,
    };
    const claimed = await db
      .insert(orderSourcing)
      .values({ orderId, ...claim })
      .onConflictDoUpdate({
        target: orderSourcing.orderId,
        set: claim,
        setWhere: opts.force
          ? undefined
          : or(ne(orderSourcing.status, "searching"), lt(orderSourcing.startedAt, new Date(now.getTime() - STALE_MS))),
      })
      .returning({ orderId: orderSourcing.orderId });
    if (claimed.length === 0) return null;

    const save = ({ options, problem, finishedAt = new Date() }: Outcome) =>
      db
        .update(orderSourcing)
        .set({ status: problem ? "failed" : "done", options, problem, finishedAt })
        .where(and(eq(orderSourcing.orderId, orderId), eq(orderSourcing.runId, runId)));

    if (!sourcingEnabled()) {
      await save({ options: [], problem: "no_key" });
      return null;
    }
    if (same?.finishedAt) {
      // Keeping when it was really searched, so old prices don't look new.
      await save({ options: same.options, problem: null, finishedAt: same.finishedAt });
      return null;
    }

    return async () => {
      let outcome: Outcome;
      try {
        const options = await searchSellers(wantedItem(order.itemId, order.itemName), country, order.fuel);
        outcome = { options, problem: options.length ? null : "nothing_found" };
      } catch (err) {
        const problem = problemOf(err);
        console.error(`[sourcing] search failed: ${problem}`);
        outcome = { options: [], problem };
      }
      await save(outcome).catch(logFailure);
    };
  } catch (err) {
    logFailure(err);
    return null;
  }
}

/** Only the kind of error: a database error can quote what it was given. */
function logFailure(err: unknown) {
  console.error(`[sourcing] search failed: ${err instanceof Error ? err.name : "unknown"}`);
}
