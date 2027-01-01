// What an order means for the admin looking at it.
import type { AdminOrder } from "@/lib/orders";
import { findShopItem } from "@/lib/shop";
import { countryName } from "@/lib/sourcing/country";
import { queueState, waited } from "./view";

/** After this long, opening a seller's page doesn't mean they're still buying. */
const BUYING_MS = 30 * 60 * 1000;

const buyingNow = (order: AdminOrder, now: number) =>
  order.buyingById && order.buyingAt && now - order.buyingAt.getTime() < BUYING_MS
    ? { id: order.buyingById, by: order.buyingBy ?? "Another admin", ago: waited(order.buyingAt, now) }
    : null;

/** `me` is the admin's user id, since two people can have the same name. */
export function buyer(order: AdminOrder, me: string, now: number) {
  const buying = buyingNow(order, now);
  return {
    someoneElse: buying && buying.id !== me ? buying : null,
    iOpened: buying?.id === me,
  };
}

/** Where it's going: what they typed, or what an admin picked when we couldn't tell. */
export const countryOf = (order: AdminOrder): string | null => order.countryCode ?? order.sourcing?.country ?? null;

export const countryLabel = (order: AdminOrder): string | null => {
  const code = countryOf(order);
  return code ? countryName(code) : null;
};

/** The short line in the queue. */
export function nextStep(order: AdminOrder, me: string, now: number): { text: string; warn?: boolean } {
  if (!order.address) {
    return { text: findShopItem(order.itemId)?.grant ? "Send a grant" : "Send it yourself" };
  }
  if (findShopItem(order.itemId)?.buy === false) return { text: "Send it yourself" };
  const other = buyer(order, me, now).someoneElse;
  if (other) return { text: `${other.by} is buying it`, warn: true };
  if (order.address === "unreadable") return { text: "Address unreadable", warn: true };
  if (!countryOf(order)) return { text: "Pick the country", warn: true };
  return queueState(order.sourcing, order.fuel);
}
