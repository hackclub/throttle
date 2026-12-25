"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { cancelOrder, deleteOrder, fulfilOrder, reopenOrder } from "@/lib/orders";
import { notifyOrderCancelled, notifyOrderFulfilled } from "@/lib/slack-notify";

const MAX_NOTE_CHARS = 500;

function read(formData: FormData) {
  return {
    orderId: String(formData.get("orderId") ?? ""),
    note: String(formData.get("note") ?? "").trim().slice(0, MAX_NOTE_CHARS),
  };
}

// Each of these does nothing if someone else got to the order first.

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
