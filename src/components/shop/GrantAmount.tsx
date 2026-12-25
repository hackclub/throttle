"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { GRANT_MAX, snapGrant } from "@/lib/shop";

/** Whole dollars from what was typed: "12.50" is 12 and "1,000" is 1000. */
const readDollars = (typed: string) =>
  Number(typed.replace(/[.,]\d{0,2}$/, "").replace(/[.,]/g, ""));

/** How big a grant to get: one step at a time with the buttons, or type an amount. */
export function GrantAmount({
  dollars,
  step,
  name,
  onChange,
}: {
  dollars: number;
  /** The smallest amount, and how much each press adds. */
  step: number;
  name: string;
  onChange: (dollars: number) => void;
}) {
  // What's being typed. It only counts once they leave the box.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(dollars);
  const change = (by: number) => {
    setDraft(null);
    onChange(snapGrant(dollars + by, step));
  };
  const stepButton = buttonClass({ variant: "secondary", size: "sm", className: "w-8 shrink-0 px-0!" });

  return (
    <div role="group" aria-label={`${name} amount`} className="mt-3 flex gap-1.5">
      <button
        type="button"
        aria-label={`$${step} less`}
        disabled={dollars <= step}
        onClick={() => change(-step)}
        className={stepButton}
      >
        <Icon name="minus" size={14} />
      </button>
      <label className="flex h-8 min-w-0 flex-1 cursor-text items-center justify-center rounded-lg border border-line bg-mist font-mono font-semibold tabular-nums focus-within:border-hc-blue focus-within:ring-2 focus-within:ring-hc-blue/40">
        <span aria-hidden>$</span>
        <input
          aria-label="Dollars"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, "").slice(0, 7))}
          onBlur={() => {
            if (draft && /\d/.test(draft)) onChange(snapGrant(readDollars(draft), step));
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          style={{ width: `${Math.max(text.length, 1)}ch` }}
          className="bg-transparent text-base outline-none"
        />
      </label>
      <button
        type="button"
        aria-label={`$${step} more`}
        disabled={dollars >= GRANT_MAX}
        onClick={() => change(step)}
        className={stepButton}
      >
        <Icon name="plus" size={14} />
      </button>
    </div>
  );
}
