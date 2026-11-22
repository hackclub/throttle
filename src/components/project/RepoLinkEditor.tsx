"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { updateRepoUrl } from "@/app/(workspace)/projects/actions";
import type { RepoUrlState } from "@/app/(workspace)/projects/form-state";
import { Button } from "@/components/ui/Button";
import { Input, describedBy } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";

const initial: RepoUrlState = {};

type Props = {
  projectId: string;
  repoUrl: string | null;
  /** Owner, while the project is drafting or sent back. */
  canEdit: boolean;
  /** Start with the form open (the page was linked with ?edit=repo). */
  defaultOpen?: boolean;
};

/** The repo link in the project header, with an inline form to add or change it. */
export function RepoLinkEditor({ projectId, repoUrl, canEdit, defaultOpen = false }: Props) {
  const [state, formAction, pending] = useActionState(
    updateRepoUrl.bind(null, projectId),
    initial,
  );
  const [open, setOpen] = useState(canEdit && defaultOpen);
  // Close the form once a save goes through, and hide an old error on reopen.
  const [seen, setSeen] = useState(state);
  const [dismissed, setDismissed] = useState<RepoUrlState | null>(null);
  if (state !== seen) {
    setSeen(state);
    if (state.saved) setOpen(false);
  }
  const error = state.error && state !== dismissed ? state.error : undefined;

  const repo = parseRepoUrl(repoUrl);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  function openForm() {
    setDismissed(state);
    setOpen(true);
  }

  return (
    <>
      <span id="repo" className="inline-flex min-w-0 scroll-mt-6 items-center gap-2">
        {repo && (
          <a
            href={repoWebUrl(repo)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-0 items-center gap-1 font-mono text-xs text-hc-blue-dark hover:underline"
          >
            <span className="truncate">
              {repo.owner}/{repo.repo}
            </span>
            <Icon name="external" size={13} className="shrink-0" />
          </a>
        )}
        {canEdit && !open && (
          <button
            type="button"
            onClick={openForm}
            className="rounded-md text-sm text-hc-blue-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
          >
            {repo ? "Edit" : "Add GitHub repo"}
          </button>
        )}
      </span>

      {open && (
        <form onSubmit={onSubmit} noValidate className="mt-1 w-full max-w-xl space-y-1.5">
          <label htmlFor="repoUrl" className="block text-sm font-medium text-hc-dark">
            GitHub repo
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="repoUrl"
              name="repoUrl"
              type="url"
              inputMode="url"
              defaultValue={repo ? repoWebUrl(repo) : (repoUrl ?? "")}
              placeholder="https://github.com/you/your-plane"
              className="min-w-0 flex-1 font-mono"
              invalid={!!error}
              aria-describedby={describedBy("repoUrl", { hint: true, error })}
              autoFocus
            />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          <p id="repoUrl-hint" className="text-sm text-hc-muted">
            It has to be public, with your bom.csv in the root. Leave it empty to remove it.
          </p>
          {error && (
            <p id="repoUrl-error" className="text-sm text-cherry">
              {error}
            </p>
          )}
        </form>
      )}
    </>
  );
}
