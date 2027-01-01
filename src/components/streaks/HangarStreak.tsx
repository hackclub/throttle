import Link from "next/link";
import type { StreakView } from "@/lib/maker-streak";
import { DAY_ENDS_HOUR, DAY_MINUTES, FREEZE_FROM, RESOLUTION_MIN_DAYS, RESOLUTION_PERCENT } from "@/lib/streaks";
import { ENDS_LABEL, plural, shortDay } from "./dates";
import { DmSwitch } from "./DmSwitch";
import { Meter } from "./Meter";
import { ResolutionText } from "./ResolutionText";
import { ResolutionForm } from "./ResolutionForm";
import { StreakWeek } from "./StreakWeek";
import { TimeZoneSync } from "./TimeZoneSync";

const DEFAULT_GOAL = 20;
const panelTitle = "font-mono text-xs font-semibold uppercase tracking-wider text-hc-dark";

/** The hangar's resolution and streak. */
export function HangarStreak({ view }: { view: StreakView }) {
  const offer = view.resolution !== null || view.maxGoal >= RESOLUTION_MIN_DAYS;
  return (
    <div className="min-w-0 divide-y divide-line rounded-lg border border-line bg-white">
      <TimeZoneSync saved={view.timeZone} />
      {offer && <Resolution view={view} />}
      <Streak view={view} />
    </div>
  );
}

function Resolution({ view }: { view: StreakView }) {
  const r = view.resolution;

  if (!r) {
    return (
      <section className="space-y-3 px-5 py-4" aria-labelledby="resolution-title">
        <h2 id="resolution-title" className={panelTitle}>
          Your resolution
        </h2>
        <p className="text-sm text-hc-dark/80">
          Say how many days you&apos;ll journal on by {ENDS_LABEL}. Keep it and you get +
          {RESOLUTION_PERCENT}% fuel on Build Reviews, unused design hours included. <DocsLink />
        </p>
        <ResolutionForm
          open="Make a resolution"
          goalDays={Math.min(Math.max(DEFAULT_GOAL, RESOLUTION_MIN_DAYS), view.maxGoal)}
          note=""
          min={RESOLUTION_MIN_DAYS}
          max={view.maxGoal}
          hint={`${RESOLUTION_MIN_DAYS} to ${view.maxGoal}. Only days from today count. You can raise it later, but only lower it today.`}
        />
      </section>
    );
  }

  const kept = r.keptAt !== null;
  const over = r.daysLeft === 0;
  const madeToday = r.startsOn === view.today;
  const min = madeToday ? RESOLUTION_MIN_DAYS : r.goalDays;
  // The server doesn't check a number that stays, so the field has to allow it.
  const max = Math.max(r.goalDays, view.maxGoal);
  const done = Math.min(r.doneDays, r.goalDays);

  return (
    <section className="space-y-3 px-5 py-4" aria-labelledby="resolution-title">
      <h2 id="resolution-title" className={panelTitle}>
        Your resolution
      </h2>
      <ResolutionText resolution={r} />

      {kept ? (
        <p className="text-sm text-hc-dark">
          <strong>You kept it.</strong> {plural(r.doneDays, "day")} journaled. +{RESOLUTION_PERCENT}% fuel on your
          Build Reviews, unused design hours included.
        </p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="font-mono text-sm font-bold tabular-nums">
              {done} of {r.goalDays} days
            </p>
            <p className="font-mono text-xs tabular-nums text-hc-muted">
              {over ? `ended ${ENDS_LABEL}` : `${plural(r.daysLeft, "day")} left, today included`}
            </p>
          </div>
          <Meter value={done} max={r.goalDays} label="Resolution progress" />
          {over && (
            <p className="text-sm text-hc-dark/80">
              It&apos;s over, and you got to {plural(done, "day")} of {r.goalDays}. Those journal entries are still
              yours, and so is everything you built.
            </p>
          )}
        </div>
      )}

      {(kept || !over) && (
        <ResolutionForm
          open={kept ? "Edit note" : "Edit"}
          goalDays={r.goalDays}
          note={r.note ?? ""}
          min={min}
          max={max}
          kept={kept}
          hint={
            madeToday
              ? `${min} to ${max}. You can only lower it today.`
              : `${min} to ${max}. You can raise it, but not lower it.`
          }
        />
      )}
    </section>
  );
}

function Streak({ view }: { view: StreakView }) {
  const { streak, next, percent } = view;
  const short = Math.max(0, DAY_MINUTES - streak.todayMinutes);
  return (
    <section className="grid gap-5 px-5 py-4 md:grid-cols-2" aria-labelledby="streak-title">
      <div className="min-w-0 space-y-3">
        <h2 id="streak-title" className={panelTitle}>
          Streak
        </h2>
        <p className="font-mono text-2xl font-bold tabular-nums">{plural(streak.current, "day")}</p>
        <StreakWeek week={view.week} />
      </div>
      <div className="min-w-0 space-y-3 text-sm">
        <div className="space-y-1.5">
          <p className="font-mono tabular-nums">
            Today: {streak.todayMinutes} of {DAY_MINUTES} min
          </p>
          <Meter value={streak.todayMinutes} max={DAY_MINUTES} label="Minutes journaled today" />
          <p className="text-hc-dark/80">
            {streak.todayDone
              ? "Today counts."
              : `Journal ${plural(short, "more minute")} ${streak.current > 0 ? "to keep it going" : "to start a streak"}. Your day ends at ${DAY_ENDS_HOUR}am.`}
          </p>
        </div>
        <p className="text-hc-dark/80">
          <strong className="text-hc-dark">Freeze: {streak.frozenDay ? "used" : "ready"}.</strong>{" "}
          {streak.frozenDay
            ? `It covered ${shortDay(streak.frozenDay)}.`
            : `It covers one missed day by itself, once your streak is ${FREEZE_FROM} days.`}
        </p>
        <p className="text-hc-dark/80">
          {next
            ? `Next bonus: +${next.percent}% fuel at ${next.days} days${percent ? ` (you're at +${percent}%)` : ""}.`
            : `You're at the top streak bonus, +${percent}% fuel.`}{" "}
          The best streak while you work on an aircraft counts. <DocsLink />
        </p>
        <DmSwitch on={view.streakDms} />
      </div>
    </section>
  );
}

function DocsLink() {
  return (
    <Link href="/docs/streaks" className="text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark">
      How it works
    </Link>
  );
}
