"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { renameProject } from "@/app/(workspace)/projects/actions";
import type { RenameState } from "@/app/(workspace)/projects/form-state";
import { Button } from "@/components/ui/Button";
import { Input, describedBy } from "@/components/ui/Field";

const initial: RenameState = {};

type Props = {
  projectId: string;
  title: string;
  /** Owner, while it isn't with a reviewer or closed. */
  canRename: boolean;
};

/** The aircraft's name at the top of its page, with an inline form to rename it. */
export function ProjectTitle({ projectId, title, canRename }: Props) {
  const [state, formAction, pending] = useActionState(renameProject.bind(null, projectId), initial);
  const [open, setOpen] = useState(false);
  // Close the form once a save goes through, and hide an old error on reopen.
  const [seen, setSeen] = useState(state);
  const [dismissed, setDismissed] = useState<RenameState | null>(null);
  if (state !== seen) {
    setSeen(state);
    if (state.saved) setOpen(false);
  }
  const error = state.error && state !== dismissed ? state.error : undefined;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  function openForm() {
    setDismissed(state);
    setOpen(true);
  }

  if (canRename && open) {
    return (
      <form onSubmit={onSubmit} noValidate className="max-w-2xl space-y-1.5">
        <h1 className="sr-only">{title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            name="title"
            aria-label="Name"
            defaultValue={title}
            maxLength={80}
            className="min-w-0 flex-1 basis-60"
            invalid={!!error}
            aria-describedby={describedBy("rename", { error })}
            autoFocus
          />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
        {error && (
          <p id="rename-error" className="text-sm text-cherry">
            {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <h1 className="min-w-0 text-3xl font-bold tracking-tight break-words">{title}</h1>
      {canRename && (
        <button
          type="button"
          onClick={openForm}
          className="rounded-md text-sm text-hc-blue-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
        >
          Rename
        </button>
      )}
    </div>
  );
}
