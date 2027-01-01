// Shared between the hangar actions and the resolution form. Kept out of
// actions.ts because a "use server" file may only export async functions.

export type ResolutionState = {
  error?: string;
  fieldErrors?: { goalDays?: string; note?: string };
  savedAt?: number;
};
