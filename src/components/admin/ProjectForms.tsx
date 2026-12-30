"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { MAX_REASON_CHARS, type AdminFormState } from "@/app/(workspace)/admin/form-state";
import { deleteProjectAsAdmin, shadowBanProject, shadowUnbanProject } from "@/app/(workspace)/admin/projects/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { formatHoursExact } from "@/lib/tiers";
import { FormError } from "./FormError";

export function ShadowBanForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(shadowBanProject, {});
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Shadow ban
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="projectId" value={projectId} />
      <Input
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
        autoComplete="off"
        maxLength={MAX_REASON_CHARS}
        aria-label="Why you're shadow banning it"
        placeholder="Why? Only admins see this"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending || !reason.trim()}>
          {pending ? "Banning…" : "Shadow ban"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Go back
        </Button>
      </div>
      <FormError>{state.error}</FormError>
    </form>
  );
}

function UnbanButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant="secondary" disabled={pending}>
      {pending ? "Removing…" : "Remove shadow ban"}
    </Button>
  );
}

export function ShadowUnbanForm({ projectId }: { projectId: string }) {
  return (
    <form action={shadowUnbanProject}>
      <input type="hidden" name="projectId" value={projectId} />
      <UnbanButton />
    </form>
  );
}

type DeleteProps = { projectId: string; title: string; entries: number; minutes: number; reviews: number };

export function DeleteProjectForm({ projectId, title, entries, minutes, reviews }: DeleteProps) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(deleteProjectAsAdmin, {});
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="secondary" className="text-cherry" onClick={() => setOpen(true)}>
        Delete project
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="projectId" value={projectId} />
      <p className="break-words">
        Delete {title}? This removes the project, {entries === 1 ? "1 journal entry" : `${entries} journal entries`} (
        {formatHoursExact(minutes / 60)}) and {reviews === 1 ? "1 review" : `${reviews} reviews`}. A copy stays under
        Deleted, but it can&apos;t be restored.
      </p>
      <Input
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
        autoComplete="off"
        maxLength={MAX_REASON_CHARS}
        aria-label="Why you're deleting it"
        placeholder="Why? Only admins see this"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending || !reason.trim()}>
          {pending ? "Deleting…" : "Delete for good"}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          Go back
        </Button>
      </div>
      <FormError>{state.error}</FormError>
    </form>
  );
}
