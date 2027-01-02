"use client";

import { useActionState, useState } from "react";
import { unship } from "@/app/(workspace)/submit/actions";
import { Button } from "@/components/ui/Button";

type Props = { projectId: string; kind: "design" | "flight" };

export function UnshipControl({ projectId, kind }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(unship.bind(null, projectId), {});
  return (
    <div className="mt-4 border-t border-line pt-4 text-sm">
      {confirming ? (
        <form action={action} className="space-y-3">
          <p>
            You&apos;ll be able to change things again, but you&apos;ll lose your spot in the queue. When you
            resubmit, you go to the back and{" "}
            {kind === "design" ? "enter your cost again" : "add your video and photo again"}.
          </p>
          {state.error && <p role="alert" className="text-cherry">{state.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Unshipping…" : "Unship"}
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
              Keep my spot
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-hc-dark/80">Need to change something?</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => setConfirming(true)}>
            Unship
          </Button>
        </>
      )}
    </div>
  );
}
