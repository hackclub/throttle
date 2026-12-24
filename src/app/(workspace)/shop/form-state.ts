// Shared between the shop actions and the order form. Kept out of actions.ts
// because a "use server" file may only export async functions.

export type ShippingAddress = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string;
};

export type OrderState = {
  error?: string;
  fieldErrors?: Partial<Record<keyof ShippingAddress | "note", string>>;
};

export const MAX_NOTE_CHARS = 500;
