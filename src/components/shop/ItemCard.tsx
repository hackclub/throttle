"use client";

import { useState } from "react";
import { Fuel } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { findShopItem, goalKey, pickOption, stackGrant, type ShopItem } from "@/lib/shop";
import { GrantAmount } from "./GrantAmount";
import { ItemPicture } from "./ItemPicture";
import { OPTION_ROW, optionClass } from "./options";
import { clearGoal, setGoal, useGoals } from "./goal";
import { useShopSections } from "./sections";
import { useViewer } from "./viewer";

/** Card layouts: picture on top, picture on the left, or on the left from tablets up. */
const SHAPES = {
  tall: {
    card: "flex-col",
    picture: "p-4",
    frame: "aspect-[4/3]",
    text: "pt-0 sm:pt-0",
    name: "",
    price: "mt-auto",
  },
  wide: {
    card: "",
    picture: "w-1/2 p-2 sm:p-3",
    frame: "h-full min-h-40",
    text: "justify-center",
    name: "text-lg sm:text-xl",
    price: "",
  },
  "wide-sm": {
    card: "flex-col sm:flex-row",
    picture: "p-4 sm:w-3/5",
    frame: "aspect-[4/3] sm:aspect-auto sm:h-full sm:min-h-56",
    text: "pt-0 sm:justify-center sm:pt-4",
    name: "text-lg sm:text-xl",
    price: "mt-auto sm:mt-0",
  },
};

export type CardShape = keyof typeof SHAPES;

export function ItemCard({
  item,
  sizes,
  shape = "tall",
  className,
}: {
  item: ShopItem;
  sizes: string;
  shape?: CardShape;
  className?: string;
}) {
  const s = SHAPES[shape];
  const viewer = useViewer();
  const goal = useGoals()?.find((g) => g.id === item.id);
  const isGoal = goal !== undefined;
  const sections = useShopSections();
  // Only the key is kept, so a price that changed meanwhile shows.
  const [picked, setPicked] = useState<string>();
  // What this card is offering: the amount or version they picked, and the goal's wins.
  const offer = goal ?? findShopItem(sections, picked) ?? item;
  const enough = viewer.state === "in" && viewer.fuel >= offer.fuel;
  const pick = (next: ShopItem) => {
    setPicked(goalKey(next));
    if (isGoal) setGoal(next);
  };

  return (
    <li
      className={cx(
        "relative flex overflow-hidden rounded-lg border bg-white",
        isGoal ? "border-hc-red" : "border-line",
        s.card,
        className,
      )}
    >
      <div className={cx("@container", s.picture)}>
        <div className={cx("relative", s.frame)}>
          <ItemPicture picture={offer.picture} sizes={sizes} />
        </div>
      </div>

      <div className={cx("flex flex-1 flex-col p-3 sm:p-4", s.text)}>
        <h3 className={cx("font-bold leading-snug", s.name)}>{item.name}</h3>
        <p className="mt-1 text-sm text-hc-dark/80">{offer.blurb}</p>
        {offer.note && <p className="mt-1 text-sm text-hc-muted">{offer.note}</p>}
        {item.grant && offer.grant && (
          <GrantAmount
            dollars={offer.grant}
            step={item.grant}
            name={item.name}
            onChange={(dollars) => pick(stackGrant(item, dollars))}
          />
        )}
        {item.options && (
          <div role="group" aria-label={`${item.name} version`} className={OPTION_ROW}>
            {item.options.map((option) => {
              const version = pickOption(item, option.id);
              const chosen = version.option === offer.option;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => pick(version)}
                  className={optionClass(chosen)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        <div className={cx("pt-3", s.price)}>
          <Fuel amount={offer.fuel} size="md" className="-ml-1 text-lg font-semibold" />
        </div>
        {enough && (
          <Button href={`/shop/order?item=${goalKey(offer)}`} size="sm" className="mt-3 w-full">
            Order<span className="sr-only">: {offer.name}</span>
          </Button>
        )}
        <button
          type="button"
          aria-pressed={isGoal}
          onClick={() => (isGoal ? clearGoal(item.id) : setGoal(offer))}
          className={buttonClass({
            // One red button per card: ordering, once they can.
            variant: isGoal && !enough ? "primary" : "secondary",
            size: "sm",
            className: enough ? "mt-1.5 w-full" : "mt-3 w-full",
          })}
        >
          {isGoal && <Icon name="check" size={14} />}
          {isGoal ? "In your goals" : "Set as goal"}
          <span className="sr-only">: {offer.name}</span>
        </button>
      </div>
    </li>
  );
}
