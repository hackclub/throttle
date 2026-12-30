// Shared between the admin actions and their forms. Kept out of the actions
// files because a "use server" file may only export async functions.

/** `savedId` changes on every save, so the form can clear itself. */
export type AdminFormState = { error?: string; savedId?: string };

export const MAX_NOTE_CHARS = 2000;
export const MIN_REASON_CHARS = 3;
export const MAX_REASON_CHARS = 500;
export const MAX_FUEL_CHANGE = 1_000_000;

/** The "why" admins type before banning, deleting and the like. */
export function readReason(formData: FormData): { reason: string; error?: string } {
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < MIN_REASON_CHARS) return { reason, error: "Say why." };
  if (reason.length > MAX_REASON_CHARS) return { reason, error: `Keep the reason under ${MAX_REASON_CHARS} characters.` };
  return { reason };
}
