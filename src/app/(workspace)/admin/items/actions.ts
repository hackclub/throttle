"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { SHOP } from "@/lib/shop";
import { addItem as insertItem, listAdminItems, saveItem as updateItem } from "@/lib/shop-items";
import { parseLink } from "@/lib/sourcing/input";
import { isCoverUrl } from "@/lib/upload-rules";
import { MAX_ITEM_CHARS, type ItemState } from "./form-state";

const MAX_FUEL = 1_000_000_000;
const MAX_CENTS = 5_000_000_000_000; // the reactor is $17.5 billion

const field = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

/** "$1,250.5" as 125050. Null if it isn't an amount. Goes higher than parseUSDCents, for the dream items. */
function parseCents(value: string): number | null {
  const clean = value.replace(/^\$\s*/, "").replace(/,(?=\d{3}(?:\D|$))/g, "");
  return /^\d{1,11}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

/** Reads the fields that editing and adding share. Empty costs are null, not free. */
function read(formData: FormData, { isNew = false } = {}) {
  const errors: NonNullable<ItemState["fieldErrors"]> = {};
  const text = (key: keyof typeof MAX_ITEM_CHARS) => {
    const value = field(formData, key);
    if (value.length > MAX_ITEM_CHARS[key]) errors[key] = `Keep it under ${MAX_ITEM_CHARS[key]} characters.`;
    return value;
  };
  const cents = (key: "cost" | "shipping") => {
    const value = field(formData, key);
    if (!value) return null;
    const amount = parseCents(value);
    if (amount === null || amount > MAX_CENTS) errors[key] = "Enter dollars, like 24.90.";
    return amount;
  };

  const name = text("name");
  if (!name) errors.name = "It needs a name.";
  const blurb = text("blurb");
  if (!blurb) errors.blurb = "Say what it is.";

  const typedFuel = field(formData, "fuel").replaceAll(",", "");
  const fuel = /^\d+$/.test(typedFuel) ? Number(typedFuel) : 0;
  if (fuel < 1 || !Number.isSafeInteger(fuel)) errors.fuel = "Enter a whole number above 0.";

  const vendorUrl = parseLink(field(formData, "vendorUrl"));
  if (vendorUrl === false) errors.vendorUrl = "The link has to be a full https:// address.";

  // "" keeps what's there, "reset" goes back to the one in shop.ts.
  const photo = field(formData, "photo");
  if (photo && photo !== "reset" && !isCoverUrl(photo)) errors.photo = "Use a JPG, PNG or WebP photo.";
  if (isNew && !photo) errors.photo = "Add a photo.";

  return {
    errors,
    photo,
    name,
    blurb,
    note: text("note"),
    ask: text("ask"),
    fuel,
    costs: {
      costCents: cents("cost"),
      shippingCents: cents("shipping"),
      vendor: text("vendor") || null,
      vendorUrl: vendorUrl || null,
      staffNote: text("staffNote") || null,
    },
  };
}

const failed = (fieldErrors: ItemState["fieldErrors"] = {}) => Object.keys(fieldErrors).length > 0;

export async function saveItem(_prev: ItemState, formData: FormData): Promise<ItemState> {
  const admin = await requireAdmin();
  const key = field(formData, "key");
  const items = await listAdminItems();
  const item = items.find((i) => i.key === key);
  if (!item) return { error: "That item isn't in the shop anymore. Reload the page." };

  const { errors, photo, costs, ...values } = read(formData);
  // The dream items cost more than this, so only a new price is checked.
  if (photo === "reset" && !item.original) errors.photo = "Add a photo.";
  if (values.fuel !== item.now.fuel && values.fuel > MAX_FUEL) errors.fuel = "That's too much fuel.";
  if (failed(errors)) return { fieldErrors: errors };

  // Only what differs is kept, so later changes to shop.ts still reach the rest.
  const { original } = item;
  const base = item.isVersion ? items.find((i) => i.key === key.split(":")[0]) : undefined;
  // A version without its own words or price follows the item, changes included.
  const usual = <K extends keyof NonNullable<typeof original>>(name: K) =>
    base && original?.[name] === base.original?.[name] ? base.now[name] : original?.[name];
  const own = (name: "name" | "blurb" | "note" | "ask") => (values[name] === usual(name) ? null : values[name]);
  const saved = await updateItem(
    key,
    Number(field(formData, "version")) || 0,
    {
      name: own("name"),
      blurb: own("blurb"),
      note: own("note"),
      ask: item.isVersion ? null : own("ask"),
      fuel: values.fuel === usual("fuel") ? null : values.fuel,
      ...(photo && { photo: photo === "reset" ? null : photo }),
      hidden: field(formData, "hidden") === "on",
      // A grant has no vendor or cost to fill in, but can have a note.
      ...(item.kind === "grant" ? { staffNote: costs.staffNote } : costs),
    },
    admin.id,
  );
  if (!saved) return { error: "Someone else just changed this item. Reload to see it, then try again." };
  revalidatePath("/", "layout");
  return { saved: key };
}

/** "RadioMaster TX16S (Mark II)" as "radiomaster-tx16s-mark-ii". */
const slug = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");

export async function addItem(_prev: ItemState, formData: FormData): Promise<ItemState> {
  const admin = await requireAdmin();
  const { errors, photo, costs, ...values } = read(formData, { isNew: true });
  const section = field(formData, "section");
  if (!SHOP.some((s) => s.id === section)) errors.section = "Pick a section.";
  if (values.fuel > MAX_FUEL) errors.fuel = "That's too much fuel.";
  const key = slug(values.name);
  if (values.name && !key) errors.name = "Use some letters or numbers in the name.";
  if (failed(errors)) return { fieldErrors: errors };

  const added = await insertItem(
    {
      key,
      section,
      ...values,
      photo,
      digital: field(formData, "digital") === "on",
      hidden: field(formData, "hidden") === "on",
      ...costs,
    },
    admin.id,
  );
  if (!added) return { fieldErrors: { name: "There's already an item with this name." } };
  revalidatePath("/", "layout");
  return { saved: key };
}
