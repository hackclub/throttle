"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { FUEL_PER_HOUR, formatHours } from "@/lib/tiers";
import { FuelGauge } from "./FuelGauge";
import { ItemPicture } from "./ItemPicture";
import { goalKey } from "@/lib/shop";
import { setGoal, useGoal } from "./goal";
import type { Viewer } from "./ShopFloor";

const label = "text-sm text-hc-muted";

/** The goal, laid out like a boarding pass: the item on the left, what's left on the stub. */
export function GoalPass({ viewer }: { viewer: Viewer }) {
  const goal = useGoal();
  const fuel = viewer.state === "in" ? viewer.fuel : 0;

  if (!goal) {
    return (
      <Pass
        label="Your goal"
        hidden={goal === undefined}
        picture={<ItemPicture picture={{ kind: "art", src: "/art/biplane.png" }} sizes="128px" />}
        stub={
          <>
            <p className={label}>One hour earns</p>
            <Fuel amount={FUEL_PER_HOUR} className="-ml-1.5 mt-1 block text-3xl font-semibold" />
          </>
        }
      >
        <h2 className="font-mono text-xl font-semibold">Where are you headed?</h2>
        <p className="mt-1 max-w-[46ch] text-hc-dark/80">
          Set anything below as your goal, and this pass keeps track of how far you have to go.
        </p>
      </Pass>
    );
  }

  const left = goal.fuel - fuel;
  return (
    <Pass
      label="Your goal"
      picture={<ItemPicture picture={goal.picture} sizes="128px" />}
      stub={
        left > 0 ? (
          <>
            <p className={label}>Hours to go</p>
            {/* Millions only fit the stub a size smaller. */}
            <p
              className={cx(
                "mt-1 font-mono font-semibold tabular-nums",
                left < 1_000_000 ? "text-3xl" : "text-2xl",
              )}
            >
              {formatHours(left / FUEL_PER_HOUR)}
            </p>
            {viewer.state === "out" && (
              <Button href="/signin" size="sm" className="mt-3">
                Sign in to start
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="font-mono text-xl font-semibold">Full tank</p>
            <Button href={`/shop/order?item=${goalKey(goal)}`} size="sm" className="mt-3">
              Order it
            </Button>
          </>
        )
      }
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className={label}>Your goal</p>
        <button
          type="button"
          onClick={() => setGoal(null)}
          className="rounded-sm text-sm text-hc-muted underline underline-offset-2 transition-colors hover:text-hc-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
        >
          Remove
        </button>
      </div>
      <h2 className="font-mono text-xl font-semibold">{goal.name}</h2>
      <FuelGauge fuel={fuel} price={goal.fuel} name={goal.name} className="mt-3" />
      <p className="mt-1.5 text-sm text-hc-dark/80">
        <span className="font-mono tabular-nums">{fuel.toLocaleString("en-US")}</span> of{" "}
        <span className="font-mono tabular-nums">{goal.fuel.toLocaleString("en-US")}</span> fuel
      </p>
    </Pass>
  );
}

/** The boarding pass itself. The order page uses it too. */
export function Pass({
  label,
  picture,
  stub,
  hidden,
  children,
}: {
  /** What this is, for screen readers. */
  label: string;
  picture: ReactNode;
  stub: ReactNode;
  /** Holds the space until we know whether there's a goal. */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="relative flex flex-col overflow-hidden rounded-lg border border-line bg-white sm:min-h-40 sm:flex-row"
    >
      <span aria-hidden className="airmail-edge absolute inset-y-0 left-0 w-1.5" />
      <div className={`flex flex-1 items-center gap-4 py-5 pl-6 pr-5 sm:gap-6 sm:pl-8 ${hidden ? "invisible" : ""}`}>
        <div className="@container relative size-20 shrink-0 sm:size-28">{picture}</div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <div className="relative border-t border-dashed border-hc-muted/50 sm:w-60 sm:border-l sm:border-t-0">
        {/* Punched holes at both ends of the tear line. */}
        <span
          aria-hidden
          className="absolute -left-2 -top-2 size-4 rounded-full border border-line bg-[#e6dcc3]"
        />
        <span
          aria-hidden
          className="absolute -right-2 -top-2 size-4 rounded-full border border-line bg-[#e6dcc3] sm:-bottom-2 sm:-left-2 sm:right-auto sm:top-auto"
        />
        <div className={`flex h-full flex-col items-start justify-center px-6 py-4 ${hidden ? "invisible" : ""}`}>
          {stub}
        </div>
      </div>
    </section>
  );
}
