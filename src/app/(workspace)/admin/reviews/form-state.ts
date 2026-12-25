// Shared between the review actions and the decision panel. Kept out of
// actions.ts because a "use server" file may only export async functions.

export type DecideState = {
  error?: string;
  fieldErrors?: Partial<Record<ReviewField, string>>;
};

export type ReviewField =
  | "hoursOverride"
  | "tier"
  | "technicalFeatures"
  | "justification"
  | "hoursChangeReason"
  | "feedback";

/** Approved hours go to Hack Club, so they need more than a return or reject does. */
export const MIN_JUSTIFICATION_CHARS: Record<ReviewResult, number> = {
  approved: 100,
  returned: 20,
  rejected: 20,
};
export const MIN_FEATURES_CHARS = 40;
export const MIN_HOURS_REASON_CHARS = 30;
/** What a journal entry shows, one line each. */
export const MAX_PROOF_CHARS = 200;
export const proofField = (entryId: string) => `proof:${entryId}`;
export const MAX_REVIEW_TEXT_CHARS = 5_000;
export const MAX_OVERRIDE_HOURS = 500;

export const RESULTS = ["approved", "returned", "rejected"] as const;
export type ReviewResult = (typeof RESULTS)[number];
