import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import type { LogEntryState } from "@/app/(workspace)/projects/form-state";

/** What someone has typed in a journal entry but not saved. Photos are ones already uploaded. */
export type JournalDraft = { body: string; hours: string | null; minutes: string; photos: string[] };

/** An edit has its own draft, so it can't mix with a new entry on the same project. */
export const draftKey = (projectId: string, entryId?: string) =>
  entryId ? `throttle-draft-entry-${entryId}` : `throttle-draft-${projectId}`;

export function readDraft(key: string): JournalDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof draft?.body !== "string") return null;
    return {
      body: draft.body,
      hours: typeof draft.hours === "string" ? draft.hours : null,
      minutes: typeof draft.minutes === "string" ? draft.minutes : "0",
      photos: Array.isArray(draft.photos) ? draft.photos.filter((p: unknown) => typeof p === "string") : [],
    };
  } catch {
    return null; // storage blocked, or not something we wrote
  }
}

export function writeDraft(key: string, draft: JournalDraft | null) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    // Storage blocked or full: the draft just isn't kept.
  }
}

/**
 * Saves an entry and forgets its draft. A save that breaks becomes a message in
 * the form. Left alone it would replace the whole page, and the notes with it.
 */
export async function saveEntry(
  key: string,
  prev: LogEntryState,
  save: () => Promise<LogEntryState>,
): Promise<LogEntryState> {
  try {
    const result = await save();
    if (result.savedId && result.savedId !== prev.savedId) writeDraft(key, null);
    return result;
  } catch (err) {
    unstable_rethrow(err); // Redirects, like having to sign in again.
    console.error("[journal] couldn't save", err);
    return {
      savedId: prev.savedId,
      // The site was updated after this page was opened, so only a refresh can fix it.
      ...(unstable_isUnrecognizedActionError(err)
        ? { outdated: true }
        : { error: "That didn't save. Your notes are still here, so give it another try." }),
    };
  }
}
