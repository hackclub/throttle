"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { addressSchema, forgetImportedAddress } from "@/lib/address";
import { idvMessage, isIdvVerified, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import { cancelOrder, deliverOrder, placeOrder } from "@/lib/orders";
import { goalKey } from "@/lib/shop";
import { findForSale } from "@/lib/shop-items";
import { notifyOrderCancelled, notifyOrderPlaced } from "@/lib/slack-notify";
import { findSellers } from "@/lib/sourcing";
import { MAX_NOTE_CHARS, type OrderState, type ShippingAddress } from "./form-state";

const str = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function orderItem(_prev: OrderState, formData: FormData): Promise<OrderState> {
  const user = await requireUser();

  // Only the key comes from the form. The name and price are always ours.
  const key = str(formData, "item");
  const item = await findForSale(key);
  // A version that was taken out falls back to the first, which isn't what they picked.
  if (!item || goalKey(item) !== key) return { error: "That's not in the shop anymore." };
  if (str(formData, "price") !== String(item.fuel)) {
    return { error: `The price changed to ${item.fuel} fuel. Reload the page if you still want it.` };
  }
  const requestKey = str(formData, "requestKey");
  if (!/^[\w-]{20,40}$/.test(requestKey)) return { error: "Something went wrong. Reload the page and try again." };

  const fieldErrors: OrderState["fieldErrors"] = {};
  let address: ShippingAddress | null = null;
  if (!item.digital) {
    const parsed = addressSchema.safeParse(
      Object.fromEntries(Object.keys(addressSchema.shape).map((key) => [key, str(formData, key)])),
    );
    if (parsed.success) address = parsed.data;
    else {
      for (const issue of parsed.error.issues) {
        fieldErrors[issue.path[0] as keyof ShippingAddress] ??= issue.message;
      }
    }
  }
  const note = str(formData, "note");
  if (item.ask && !note) fieldErrors.note = "We need this to send it to you.";
  if (note.length > MAX_NOTE_CHARS) fieldErrors.note = `Keep it under ${MAX_NOTE_CHARS} characters.`;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const idv = await refreshIdv(user);
  if (!isIdvVerified(idv.status)) return { error: idvMessage(idv.status, idv.fresh, "order") };

  const placed = await placeOrder({ userId: user.id, item, address, note, requestKey });
  if (placed === "not_enough_fuel") return { error: "You don't have enough fuel for this anymore." };

  if (placed.isNew) {
    after(() => notifyOrderPlaced(placed.orderId));
    // So the sellers are already there when an admin opens the order.
    if (address) after(() => findSellers(placed.orderId));
  }
  if (address) await forgetImportedAddress();
  revalidatePath("/", "layout"); // the fuel count is in the header
  redirect(`/shop/orders?placed=${placed.orderId}`);
}

/** A maker changing their mind before we've sent it. */
export async function cancelOwnOrder(formData: FormData): Promise<void> {
  const user = await requireUser();
  const orderId = str(formData, "orderId");
  if (await cancelOrder(orderId, user.id, { ownerId: user.id })) {
    after(() => notifyOrderCancelled(orderId, "maker"));
  }
  revalidatePath("/", "layout");
}

/** The maker saying it got there. */
export async function confirmArrived(formData: FormData): Promise<void> {
  const user = await requireUser();
  await deliverOrder(str(formData, "orderId"), user.id, { ownerId: user.id });
  revalidatePath("/", "layout");
}
