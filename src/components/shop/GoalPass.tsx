"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { FUEL_PER_HOUR } from "@/lib/tiers";
import { FuelGauge } from "./FuelGauge";
import { ItemPicture } from "./ItemPicture";
import { goalKey, type ShopItem } from "@/lib/shop";
import { clearGoal, useGoals } from "./goal";
import type { Viewer } from "./ShopFloor";

const label = "text-sm text-hc-muted";

/** The goals, laid out like a boarding pass: the item on the left, what's left on the stub. */
export function GoalPass({ viewer }: { viewer: Viewer }) {
  const goals = useGoals();
  const fuel = viewer.state === "in" ? viewer.fuel : 0;

  if (!goals?.length) {
    return (
      <Pass
        label="Your goals"
        hidden={goals === undefined}
        picture={<ItemPicture picture={{ kind: "art", src: "/art/biplane.png" }} sizes="128px" />}
        stub={
          <>
            <p className={label}>1 hour gives you</p>
            <Fuel amount={FUEL_PER_HOUR} className="-ml-1.5 mt-1 block text-3xl font-semibold" />
          </>
        }
      >
        <h2 className="font-mono text-xl font-semibold">Pick a goal</h2>
        <p className="mt-1 max-w-[46ch] text-hc-dark/80">
          set anything below as a goal ( as many as you want ) and you can see how much fuel you have
          left to go
        </p>
      </Pass>
    );
  }

  const [goal, ...more] = goals;
  const total = goals.reduce((sum, g) => sum + g.fuel, 0);
  const left = total - fuel;
  if (more.length) {
    return (
      <Pass
        label="Your goals"
        stub={
          left > 0 ? (
            <ToGo label="Fuel to go for all" left={left} signedOut={viewer.state === "out"} />
          ) : (
            <p className="font-mono text-xl font-semibold">Enough fuel for all of them!</p>
          )
        }
      >
        <p className={label}>
          Your goals, <span className="font-mono tabular-nums">{fuel.toLocaleString("en-US")}</span> of{" "}
          <span className="font-mono tabular-nums">{total.toLocaleString("en-US")}</span> fuel
        </p>
        <ul className="mt-3 space-y-3">
          {goals.map((g) => (
            <GoalRow key={g.id} goal={g} fuel={fuel} />
          ))}
        </ul>
      </Pass>
    );
  }

  return (
    <Pass
      label="Your goal"
      picture={<ItemPicture picture={goal.picture} sizes="128px" />}
      stub={
        left > 0 ? (
          <ToGo label="Fuel to go" left={left} signedOut={viewer.state === "out"} />
        ) : (
          <>
            <p className="font-mono text-xl font-semibold">Enough fuel!</p>
            <Button href={`/shop/order?item=${goalKey(goal)}`} size="sm" className="mt-3">
              Order it
            </Button>
          </>
        )
      }
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className={label}>Your goal</p>
        <RemoveGoal goal={goal} />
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

/** One of several goals. Each tank fills on its own, the stub counts them together. */
function GoalRow({ goal, fuel }: { goal: ShopItem; fuel: number }) {
  return (
    <li className="flex items-center gap-3">
      <div className="@container relative size-12 shrink-0">
        <ItemPicture picture={goal.picture} sizes="48px" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 font-bold leading-snug">{goal.name}</h2>
          <RemoveGoal goal={goal} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <FuelGauge fuel={fuel} price={goal.fuel} name={goal.name} className="min-w-24 flex-1" />
          <Fuel amount={goal.fuel} className="text-sm font-semibold" />
          {fuel >= goal.fuel && (
            <Button href={`/shop/order?item=${goalKey(goal)}`} size="sm">
              Order<span className="sr-only">: {goal.name}</span>
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function RemoveGoal({ goal }: { goal: ShopItem }) {
  return (
    <button
      type="button"
      onClick={() => clearGoal(goal.id)}
      className="shrink-0 rounded-sm text-sm text-hc-muted underline underline-offset-2 transition-colors hover:text-hc-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
    >
      Remove<span className="sr-only">: {goal.name}</span>
    </button>
  );
}

function ToGo({ label: text, left, signedOut }: { label: string; left: number; signedOut: boolean }) {
  return (
    <>
      <p className={label}>{text}</p>
      {/* Long numbers only fit the stub in a smaller size. */}
      <Fuel
        amount={left}
        className={cx(
          "-ml-1.5 mt-1 block font-semibold",
          left < 1_000_000 ? "text-3xl" : left < 100_000_000 ? "text-2xl" : "text-lg",
        )}
      />
      {signedOut && (
        <Button href="/signin" size="sm" className="mt-3">
          Sign in to start
        </Button>
      )}
    </>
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
  picture?: ReactNode;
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
        {picture && <div className="@container relative size-20 shrink-0 sm:size-28">{picture}</div>}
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
