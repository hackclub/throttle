// Shared between the submit actions and the client forms. Kept out of
// actions.ts because a "use server" file may only export async functions.

export type FieldErrors = Partial<Record<string, string>>;

export type SubmitState = {
  error?: string;
  fieldErrors?: FieldErrors;
};

export const COST_MESSAGE = "Enter what it costs in USD, like 42.50.";

export const MIN_LEARNED_CHARS = 100;
export const MAX_LEARNED_CHARS = 5_000;
