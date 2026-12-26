// Shared between the server actions and the client forms. Kept out of
// actions.ts because a "use server" file may only export async functions.

export type FieldErrors = Partial<Record<string, string>>;

export type CreateProjectState = {
  saved?: boolean;
  error?: string;
  fieldErrors?: FieldErrors;
};

export type RenameState = { error?: string; saved?: boolean };

export type RepoUrlState = {
  error?: string;
  /** Set once a save goes through: the stored link, or null if it was cleared. */
  saved?: { repoUrl: string | null };
};

export const DETAILS_EDITABLE_STATUSES = ["drafting", "design_returned"] as const;

/** Statuses where the maker can add, change or clear the repo link. */
export const REPO_EDITABLE_STATUSES = ["drafting", "design_returned", "flight_returned"] as const;

export const REPO_URL_ERROR = "Paste a GitHub repo link, like https://github.com/you/plane.";

export type LogEntryState = {
  error?: string;
  fieldErrors?: FieldErrors;
  /** id of the last saved entry; the composer remounts (clears) when it changes. */
  savedId?: string;
  /** The site was updated after this page was opened, so it can't save until it's refreshed. */
  outdated?: boolean;
};

export const MIN_BODY_CHARS = 200;
export const MAX_BODY_CHARS = 20_000;
export const MAX_PITCH_CHARS = 280;
export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 6;
export const MIN_ENTRY_MINUTES = 15;
export const MINUTE_STEPS = [0, 15, 30, 45] as const;
