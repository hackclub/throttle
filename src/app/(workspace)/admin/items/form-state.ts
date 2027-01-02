// Shared between the item actions and their forms. Kept out of actions.ts
// because a "use server" file may only export async functions.

export type ItemField =
  | "name" | "blurb" | "note" | "ask" | "fuel" | "cost" | "shipping" | "vendor" | "vendorUrl" | "staffNote" | "photo" | "section";

export type ItemState = {
  error?: string;
  fieldErrors?: Partial<Record<ItemField, string>>;
  /** The item that was saved or added. */
  saved?: string;
};

export const MAX_ITEM_CHARS = { name: 80, blurb: 200, note: 120, ask: 120, vendor: 80, staffNote: 500 } as const;
