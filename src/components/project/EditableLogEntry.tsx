"use client";

import { useActionState, useState, type ReactNode } from "react";
import { deleteLogEntry, updateLogEntry } from "@/app/(workspace)/projects/actions";
import type { LogEntryState } from "@/app/(workspace)/projects/form-state";
import { Button } from "@/components/ui/Button";
import type { EntryWithLapses, LapseStatus } from "@/lib/lapse-time";
import { ComposerForm } from "./FlightLogComposer";
import { draftKey, saveEntry, writeDraft } from "./journal-draft";

export function EditableLogEntry({ entry, lapse, children }: {
  entry: EntryWithLapses;
  lapse: LapseStatus;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<"read" | "edit" | "delete">("read");
  if (mode === "edit") return <EditForm entry={entry} lapse={lapse} onDone={() => setMode("read")} />;

  return (
    <>
      {children}
      <div className="mt-2 flex justify-end gap-1">
        {mode === "delete" ? (
          <form action={deleteLogEntry} className="flex flex-wrap items-center gap-1 text-sm">
            <input type="hidden" name="entryId" value={entry.id} />
            Delete this entry?
            <Button type="submit" variant="ghost" size="sm" className="text-cherry">Delete</Button>
            <Button variant="ghost" size="sm" onClick={() => setMode("read")}>Cancel</Button>
          </form>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={() => setMode("edit")}>Edit</Button>
            <Button variant="ghost" size="sm" onClick={() => setMode("delete")}>Delete</Button>
          </>
        )}
      </div>
    </>
  );
}

function EditForm({ entry, lapse, onDone }: { entry: EntryWithLapses; lapse: LapseStatus; onDone: () => void }) {
  const key = draftKey(entry.projectId, entry.id);
  const [state, formAction, pending] = useActionState(async (prev: LogEntryState, data: FormData) => {
    const result = await saveEntry(key, prev, () => updateLogEntry(prev, data));
    if (result.savedId) onDone();
    return result;
  }, {});
  function onCancel() {
    writeDraft(key, null);
    onDone();
  }
  return (
    <ComposerForm projectId={entry.projectId} phase={entry.phase} entry={entry} lapse={lapse}
      state={state} formAction={formAction} pending={pending} onCancel={onCancel} />
  );
}
