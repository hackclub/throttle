"use client";

import { useActionState, useState } from "react";
import type { AdminFormState } from "@/app/(workspace)/admin/form-state";
import { MAX_NOTE_CHARS } from "@/app/(workspace)/admin/form-state";
import { addNote, deleteNote } from "@/app/(workspace)/admin/notes/actions";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { formatDateTime } from "@/lib/format";
import type { NoteTarget, StaffNote } from "@/lib/staff-notes";
import { FormError } from "./FormError";

/** Notes admins leave each other about a person or an aircraft. */
export function StaffNotes({ target, notes }: { target: NoteTarget; notes: StaffNote[] }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(addNote, {});
  const [body, setBody] = useState("");
  const [savedId, setSavedId] = useState<string>();
  // Clears once it's saved, and keeps what was typed when it isn't.
  if (state.savedId !== savedId) {
    setSavedId(state.savedId);
    if (state.savedId) setBody("");
  }

  return (
    <div className="space-y-4 px-5 py-4 text-sm">
      <form action={action} className="space-y-2">
        {"userId" in target ? (
          <input type="hidden" name="userId" value={target.userId} />
        ) : (
          <input type="hidden" name="projectId" value={target.projectId} />
        )}
        <Textarea
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={MAX_NOTE_CHARS}
          aria-label="New note"
          placeholder="Only admins can see notes"
          className="min-h-20"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" variant="secondary" disabled={pending || !body.trim()}>
            {pending ? "Saving…" : "Add note"}
          </Button>
          <FormError>{state.error}</FormError>
        </div>
      </form>
      {notes.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {notes.map((note) => (
            <li key={note.id} className="space-y-1 py-3 last:pb-0">
              <p className="break-words whitespace-pre-line">{note.body}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-hc-muted">
                <span>
                  {note.authorName} ·{" "}
                  <time dateTime={note.createdAt.toISOString()}>{formatDateTime(note.createdAt)}</time>
                </span>
                <DeleteNote noteId={note.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeleteNote({ noteId }: { noteId: string }) {
  const [asking, setAsking] = useState(false);
  const link = "hover:text-hc-dark hover:underline";
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={link}>
        Delete
      </button>
    );
  }
  return (
    <form action={deleteNote} className="flex gap-3">
      <input type="hidden" name="noteId" value={noteId} />
      <button type="submit" className="text-cherry hover:underline">
        Delete for good
      </button>
      <button type="button" onClick={() => setAsking(false)} className={link}>
        Keep
      </button>
    </form>
  );
}
