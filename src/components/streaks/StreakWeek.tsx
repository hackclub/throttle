import { Icon, type IconName } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import type { StreakView } from "@/lib/maker-streak";
import { shortDay, weekday } from "./dates";

type State = StreakView["week"][number]["state"];

// Each state has its own mark and border, so colour isn't the only difference.
const STATES: Record<State, { icon: IconName; box: string; says: string }> = {
  done: { icon: "check", box: "border-hc-dark bg-hc-dark text-white", says: "journaled" },
  frozen: { icon: "snowflake", box: "border-hc-blue-dark bg-hc-blue/20 text-hc-dark", says: "covered by your freeze" },
  missed: { icon: "minus", box: "border-line text-hc-muted", says: "not enough journaled" },
  today: { icon: "clock", box: "border-dashed border-hc-dark text-hc-dark", says: "today, not there yet" },
};

/** The last 7 days, today last. */
export function StreakWeek({ week, own = true }: { week: StreakView["week"]; own?: boolean }) {
  return (
    <div>
      <ol className="grid max-w-xs grid-cols-7 gap-1.5" aria-label="Last 7 days">
        {week.map(({ day, state }) => {
          const s = STATES[state];
          const says = state === "frozen" && !own ? "covered by their freeze" : s.says;
          return (
            <li key={day} className="text-center" title={`${shortDay(day)}: ${says}`}>
              <span className={cx("flex aspect-square items-center justify-center rounded-md border", s.box)}>
                <Icon name={s.icon} />
              </span>
              <span aria-hidden className="mt-1 block font-mono text-[11px] text-hc-muted">
                {weekday(day)}
              </span>
              <span className="sr-only">{`${weekday(day)} ${shortDay(day)}: ${says}`}</span>
            </li>
          );
        })}
      </ol>
      {week.some((d) => d.state === "frozen") && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-hc-muted">
          <Icon name="snowflake" size={12} />
          covered by the freeze
        </p>
      )}
    </div>
  );
}
