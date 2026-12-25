"use client";

import { useActionState } from "react";
import type { AdminFormState } from "@/app/(workspace)/admin/form-state";
import { setProjectTier } from "@/app/(workspace)/admin/projects/actions";
import { TIERS } from "@/lib/tiers";
import { FormError } from "./FormError";

/** Saves as soon as another tier is picked. */
export function TierForm({ projectId, tier }: { projectId: string; tier: number }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(setProjectTier, {});
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="projectId" value={projectId} />
      <select
        key={tier}
        name="tier"
        defaultValue={tier}
        disabled={pending}
        aria-label="Tier"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-7 rounded-md border border-line bg-white px-2 text-xs text-hc-dark focus:border-hc-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40 disabled:bg-mist disabled:text-hc-muted"
      >
        {Object.entries(TIERS).map(([value, t]) => (
          <option key={value} value={value}>
            {t.name}
          </option>
        ))}
      </select>
      <FormError>{state.error}</FormError>
    </form>
  );
}
