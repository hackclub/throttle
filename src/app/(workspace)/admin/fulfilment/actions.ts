"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import {
  cancelOrder,
  deleteOrder,
  deliverOrder,
  fulfilOrder,
  orderFromSeller,
  reopenOrder,
  sendOrderGrant,
  setTracking,
  startBuying as recordBuyer,
  undoOrder,
} from "@/lib/orders";
import {
  notifyOrderCancelled,
  notifyOrderFulfilled,
  notifyOrderGrantSent,
  notifyOrderOrdered,
  notifyOrderTracking,
} from "@/lib/slack-notify";
import { beginSearch } from "@/lib/sourcing";
import { parseDollars, parseLink } from "@/lib/sourcing/input";
import type { FulfilState } from "./form-state";

const MAX_NOTE_CHARS = 500;
const MAX_SELLER_CHARS = 100;

const ALREADY: FulfilState = { error: "Someone else already handled this order. Reload to see it." };
const BAD_AMOUNT = "Enter the amount in dollars, like 24.90. Up to $5,000.";
const BAD_LINK = (what: string) => `The ${what} link has to be a full https:// address.`;

const field = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

function read(formData: FormData) {
  return {
    orderId: String(formData.get("orderId") ?? ""),
    note: String(formData.get("note") ?? "").trim().slice(0, MAX_NOTE_CHARS),
  };
}

// Each of these does nothing if someone else got to the order first.

export async function findSellersAgain(formData: FormData): Promise<void> {
  await requireAdmin();
  const country = field(formData, "country");
  const search = await beginSearch(read(formData).orderId, { force: true, country: country || undefined });
  // It can take a minute, so the page shows it's searching and checks back.
  if (search) after(search);
  revalidatePath("/", "layout");
}

/** Called as the admin opens a seller's page. */
export async function startBuying(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (await recordBuyer(read(formData).orderId, admin.id)) revalidatePath("/", "layout");
}

export async function markOrdered(_prev: FulfilState, formData: FormData): Promise<FulfilState> {
  const admin = await requireAdmin();
  const { orderId, note } = read(formData);
  const costCents = parseDollars(field(formData, "cost"));
  if (costCents === null) return { error: BAD_AMOUNT };
  const sellerUrl = parseLink(field(formData, "sellerUrl"));
  if (sellerUrl === false) return { error: BAD_LINK("seller") };
  const trackingUrl = parseLink(field(formData, "trackingUrl"));
  if (trackingUrl === false) return { error: BAD_LINK("tracking") };
  const seller = field(formData, "seller").slice(0, MAX_SELLER_CHARS);

  const done = await orderFromSeller(orderId, admin.id, { costCents, seller, sellerUrl, trackingUrl, note });
  if (done) after(() => notifyOrderOrdered(orderId));
  revalidatePath("/", "layout");
  return done ? { done: true } : ALREADY;
}

export async function markGrantSent(_prev: FulfilState, formData: FormData): Promise<FulfilState> {
  const admin = await requireAdmin();
  const { orderId, note } = read(formData);
  const costCents = parseDollars(field(formData, "amount"));
  if (costCents === null) return { error: BAD_AMOUNT };
  const done = await sendOrderGrant(orderId, admin.id, { costCents, note });
  if (done) after(() => notifyOrderGrantSent(orderId));
  revalidatePath("/", "layout");
  return done ? { done: true } : ALREADY;
}

export async function saveTracking(_prev: FulfilState, formData: FormData): Promise<FulfilState> {
  const admin = await requireAdmin();
  const { orderId } = read(formData);
  const trackingUrl = parseLink(field(formData, "trackingUrl"));
  if (trackingUrl === null) return { error: "Paste the tracking link first." };
  if (trackingUrl === false) return { error: BAD_LINK("tracking") };
  const saved = await setTracking(orderId, admin.id, trackingUrl);
  if (saved === "first") after(() => notifyOrderTracking(orderId));
  revalidatePath("/", "layout");
  return saved ? { done: true } : ALREADY;
}

export async function markDelivered(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  await deliverOrder(read(formData).orderId, admin.id);
  revalidatePath("/", "layout");
}

export async function undoOrdered(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  await undoOrder(read(formData).orderId, admin.id);
  revalidatePath("/", "layout");
}

export async function markFulfilled(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const { orderId, note } = read(formData);
  if (await fulfilOrder(orderId, admin.id, note)) after(() => notifyOrderFulfilled(orderId));
  revalidatePath("/", "layout");
}

export async function cancelAndRefund(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const { orderId, note } = read(formData);
  if (await cancelOrder(orderId, admin.id, { note })) after(() => notifyOrderCancelled(orderId, "staff"));
  revalidatePath("/", "layout");
}

export async function undoFulfilled(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  await reopenOrder(read(formData).orderId, admin.id);
  revalidatePath("/", "layout");
}

/** Doesn't tell the maker, since it's for orders that were never real. */
export async function removeOrder(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  await deleteOrder(read(formData).orderId, admin.id);
  revalidatePath("/", "layout");
}
