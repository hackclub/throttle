"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";

/** Copies on click and says so for a moment. */
function useCopy(text: string) {
  const [state, setState] = useState<"idle" | "copied" | "blocked">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    let next: "copied" | "blocked" = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked: the text is right there to select.
      next = "blocked";
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  };
  return { state, copy };
}

const SAID = { copied: "Copied", blocked: "Select it instead" };

/** One part of an address. The whole row is the button. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const { state, copy } = useCopy(value);
  return (
    <button
      type="button"
      onClick={copy}
      className="group grid w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
    >
      <span className="text-xs text-hc-muted">
        <span className="sr-only">Copy </span>
        {label}
      </span>
      <span className="min-w-0 break-words select-text">{value}</span>
      <span aria-live="polite" className="text-xs text-hc-muted">
        {state === "idle" ? (
          <Icon
            name="copy"
            size={14}
            className="self-center opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        ) : (
          <span className="font-bold text-hc-dark">{SAID[state]}</span>
        )}
      </span>
    </button>
  );
}

export function CopyText({
  text,
  children,
  className,
  ...rest
}: {
  text: string;
  children: ReactNode;
  className?: string;
  "data-copy-all"?: boolean;
}) {
  const { state, copy } = useCopy(text);
  return (
    <button
      type="button"
      onClick={copy}
      className={cx(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium whitespace-nowrap hover:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none",
        className,
      )}
      {...rest}
    >
      <Icon name={state === "copied" ? "check" : "copy"} size={14} />
      <span aria-live="polite">{state === "idle" ? children : SAID[state]}</span>
    </button>
  );
}
