import type { StreakView } from "@/lib/maker-streak";
import { ENDS_LABEL, plural } from "./dates";
import { ResolutionText } from "./ResolutionText";
import { StreakWeek } from "./StreakWeek";

const panelTitle = "font-mono text-xs font-semibold uppercase tracking-wider text-hc-dark";

export function ProfileStreak({ view, own }: { view: StreakView; own: boolean }) {
  const r = view.resolution;
  // Days on a shadow banned project don't count for anyone else, so check the number too.
  const kept = r !== null && r.keptAt !== null && r.doneDays >= r.goalDays;
  return (
    <section className="min-w-0 space-y-4 rounded-lg border border-line bg-white px-5 py-4">
      <h2 className={panelTitle}>Streak</h2>
      {r && (
        <div className="space-y-1">
          <ResolutionText resolution={r} />
          <p className="font-mono text-xs tabular-nums text-hc-muted">
            {kept
              ? `Kept, with ${plural(r.doneDays, "day")} journaled`
              : `${Math.min(r.doneDays, r.goalDays)} of ${r.goalDays} days${r.daysLeft === 0 ? `, ended ${ENDS_LABEL}` : ""}`}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <dl className="flex gap-8">
          <div>
            <dt className="text-xs text-hc-muted">Current</dt>
            <dd className="mt-1 font-mono text-lg font-bold tabular-nums">{plural(view.streak.current, "day")}</dd>
          </div>
          <div>
            <dt className="text-xs text-hc-muted">Longest</dt>
            <dd className="mt-1 font-mono text-lg font-bold tabular-nums">{plural(view.streak.longest, "day")}</dd>
          </div>
        </dl>
        <div className="w-full max-w-xs">
          <StreakWeek week={view.week} own={own} />
        </div>
      </div>
    </section>
  );
}
