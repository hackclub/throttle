import type { ResolutionView } from "@/lib/maker-streak";
import { ENDS_LABEL, plural } from "./dates";

/** What someone said they'd do, with their note under it. */
export function ResolutionText({ resolution }: { resolution: Pick<ResolutionView, "goalDays" | "note"> }) {
  return (
    <div>
      <p className="font-mono text-2xl font-bold tabular-nums">
        <span className="sr-only">Journal on </span>
        {plural(resolution.goalDays, "day")} by {ENDS_LABEL}
      </p>
      {resolution.note && (
        <p className="mt-1 text-sm [overflow-wrap:anywhere] text-hc-dark/80">{resolution.note}</p>
      )}
    </div>
  );
}
