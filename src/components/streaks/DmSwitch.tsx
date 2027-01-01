"use client";

import { useOptimistic, useTransition } from "react";
import { setStreakDms } from "@/app/(workspace)/hangar/actions";
import { cx } from "@/components/ui/cx";

export function DmSwitch({ on }: { on: boolean }) {
  const [shown, setShown] = useOptimistic(on);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      aria-label="Slack DM before my streak ends"
      disabled={pending}
      onClick={() =>
        start(async () => {
          setShown(!shown);
          await setStreakDms(!shown);
        })
      }
      className="inline-flex items-center gap-2 rounded-md py-1 text-sm text-hc-dark focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
    >
      <span
        aria-hidden
        className={cx(
          "flex h-5 w-9 shrink-0 items-center rounded-full border border-hc-dark/60 px-0.5 transition-colors",
          shown ? "justify-end bg-hc-dark" : "justify-start bg-mist",
        )}
      >
        <span className={cx("size-3.5 rounded-full", shown ? "bg-white" : "bg-hc-muted")} />
      </span>
      <span className="text-left">
        Slack DM before my streak ends: <span className="font-mono">{shown ? "on" : "off"}</span>
      </span>
    </button>
  );
}
