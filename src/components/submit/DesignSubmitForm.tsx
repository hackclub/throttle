"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { submitDesign } from "@/app/(workspace)/submit/actions";
import { COST_MESSAGE, type SubmitState } from "@/app/(workspace)/submit/form-state";
import { previewBonuses, totalFuel, type Percents } from "@/components/streaks/money";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, describedBy } from "@/components/ui/Field";
import { MAX_BONUS_PERCENT } from "@/lib/streaks";
import {
  FUEL_PER_HOUR,
  TIERS,
  formatHoursExact,
  formatRate,
  formatUSD,
  fuelFor,
  grantFor,
  minutesToHours,
  parseUSDCents,
  rateCents,
  type Tier,
} from "@/lib/tiers";

const TIER_KEYS = [1, 2, 3] as const satisfies readonly Tier[];
const initial: SubmitState = {};

type Props = {
  projectId: string;
  defaultTier: Tier;
  designMinutes: number;
  /** Their streak and resolution bonuses, as they stand today. */
  percents: Percents;
  /** Why the checklist blocks submitting, or null when it's complete. */
  blockedReason: string | null;
};

export function DesignSubmitForm({ projectId, defaultTier, designMinutes, percents, blockedReason }: Props) {
  const [state, formAction, pending] = useActionState(submitDesign, initial);
  const [tier, setTier] = useState<Tier>(defaultTier);
  const [cost, setCost] = useState("");
  const [costMissing, setCostMissing] = useState(false);
  const fe = state.fieldErrors ?? {};
  const hours = minutesToHours(designMinutes);

  const costCents = parseUSDCents(cost);
  const grant = grantFor(hours, tier, costCents ?? undefined);
  const unusedFuel = fuelFor(grant.unusedHours);
  const bonuses = previewBonuses(unusedFuel, percents);
  const tooMuch = costCents !== null && costCents > grant.maxCents;
  const costError = tooMuch
    ? `That's more than your hours allow. The most you can ask for is ${formatUSD(grant.maxCents)}.`
    : costCents === null && (cost.trim() !== "" || costMissing)
      ? COST_MESSAGE
      : fe.cost;

  // Submitting by hand skips React's form reset, so errors don't wipe the form.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blockedReason) return;
    if (costCents === null || tooMuch) {
      setCostMissing(true);
      document.getElementById("cost")?.focus();
      return;
    }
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
        hint="A reviewer can still bump it up or down."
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

      <Field
        label="Total cost (USD)"
        htmlFor="cost"
        hint="Everything you still need to buy for this project, with shipping and tax."
        error={costError}
      >
        <Input
          id="cost"
          name="cost"
          inputMode="decimal"
          autoComplete="off"
          placeholder={(grant.maxCents / 100).toFixed(2)}
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          className="font-mono tabular-nums"
          invalid={!!costError}
          aria-describedby={describedBy("cost", { hint: true, error: costError })}
        />
      </Field>

      <div className="space-y-2 rounded-lg border border-line bg-mist px-4 py-3 text-sm text-hc-dark/80">
        <p>
          The most you can get is{" "}
          <span className="font-mono font-bold tabular-nums text-hc-dark">
            {formatUSD(grant.maxCents)}
          </span>{" "}
          <span className="font-mono text-xs tabular-nums">
            ({formatHoursExact(hours)} × {formatUSD(rateCents(tier))})
          </span>
        </p>
        <p aria-live="polite">
          {costCents === null || tooMuch ? (
            <>
              If your project costs less, the rest of your hours turn into fuel at {FUEL_PER_HOUR} an
              hour, after Build Review.
            </>
          ) : grant.unusedHours > 0 ? (
            <>
              You&apos;d get a {formatUSD(grant.cents)} grant. The other{" "}
              {formatHoursExact(grant.unusedHours)} turns into{" "}
              <strong className="text-hc-dark">
                {unusedFuel.toLocaleString("en-US")} fuel
              </strong>{" "}
              after Build Review.{" "}
              {bonuses.length > 0
                ? `With your ${bonuses.map((b) => `+${b.percent}% ${b.kind}`).join(" and ")} bonus, that's ${totalFuel(unusedFuel, bonuses).toLocaleString("en-US")} as of today.`
                : `Streaks and a kept resolution can add up to ${MAX_BONUS_PERCENT}% on top.`}
            </>
          ) : (
            <>You&apos;d get a {formatUSD(grant.cents)} grant, which uses all of your hours.</>
          )}
        </p>
        <p>
          Your reviewer might lower your hours if some of them don&apos;t add up. If they do, you get
          less than this.
        </p>
      </div>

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
