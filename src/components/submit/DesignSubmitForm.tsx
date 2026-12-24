"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { submitDesign } from "@/app/(workspace)/submit/actions";
import type { SubmitState } from "@/app/(workspace)/submit/form-state";
import { Button } from "@/components/ui/Button";
import { Field, Select, describedBy } from "@/components/ui/Field";
import {
  TIERS,
  formatHoursExact,
  formatRate,
  formatUSD,
  grantCents,
  minutesToHours,
  rateCents,
  type Tier,
} from "@/lib/tiers";

const TIER_KEYS = [1, 2, 3] as const satisfies readonly Tier[];
const initial: SubmitState = {};

type Props = {
  projectId: string;
  defaultTier: Tier;
  designMinutes: number;
  /** Why the checklist blocks submitting, or null when it's complete. */
  blockedReason: string | null;
};

export function DesignSubmitForm({ projectId, defaultTier, designMinutes, blockedReason }: Props) {
  const [state, formAction, pending] = useActionState(submitDesign, initial);
  const [tier, setTier] = useState<Tier>(defaultTier);
  const fe = state.fieldErrors ?? {};
  const hours = minutesToHours(designMinutes);

  // Submitting by hand skips React's form reset, so errors don't wipe the form.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blockedReason) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-6 rounded-lg border border-line bg-white px-5 py-6 sm:px-6"
    >
      <input type="hidden" name="projectId" value={projectId} />

      <Field
        label="Tier"
        htmlFor="tier"
        hint={
          <>
            A reviewer can still bump it up or down.{" "}
            <span className="font-mono tabular-nums text-hc-dark/80">
              {formatHoursExact(hours)} × {formatUSD(rateCents(tier))} ={" "}
              {formatUSD(grantCents(hours, tier))}
            </span>
          </>
        }
        error={fe.tier}
      >
        <Select
          id="tier"
          name="tier"
          value={tier}
          onChange={(e) => setTier(Number(e.target.value) as Tier)}
          invalid={!!fe.tier}
          aria-describedby={describedBy("tier", { hint: true, error: fe.tier })}
        >
          {TIER_KEYS.map((t) => (
            <option key={t} value={t}>
              {TIERS[t].name} · {formatRate(t)} · {TIERS[t].blurb}
            </option>
          ))}
        </Select>
      </Field>

      {state.error && <p className="text-sm text-cherry">{state.error}</p>}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
        {blockedReason && <p className="mr-auto text-sm text-cherry">{blockedReason}</p>}
        <Button type="submit" disabled={pending || !!blockedReason}>
          {pending ? "Submitting…" : "Submit for Design Review"}
        </Button>
      </div>
    </form>
  );
}
