"use client";

import { useActionState, useState } from "react";
import { deleteProject } from "@/app/(workspace)/projects/actions";
import { Button } from "@/components/ui/Button";
import { formatHoursExact } from "@/lib/tiers";

type Props = { projectId: string; title: string; entries: number; minutes: number };

export function DeleteProjectControl({ projectId, title, entries, minutes }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(deleteProject.bind(null, projectId), {});
  return (
    <div className="mt-6 border-t border-line pt-4">
      {confirming ? (
        <form action={action} className="space-y-2 text-sm">
          <p>
            Delete {title}? This removes the aircraft and {entries === 1 ? "its 1 journal entry" : `its ${entries} journal entries`}
            {" "}({formatHoursExact(minutes / 60)}). This can&apos;t be undone.
          </p>
          {state.error && <p role="alert" className="text-cherry">{state.error}</p>}
          <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-cherry">
            Delete aircraft
          </Button>
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
        </form>
      ) : (
        <Button variant="ghost" size="sm" className="text-cherry" onClick={() => setConfirming(true)}>
          Delete aircraft
        </Button>
      )}
    </div>
  );
}
