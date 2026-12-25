import { cx } from "@/components/ui/cx";
import { SHOP, type ShopSection } from "@/lib/shop";
import { GoalPass } from "./GoalPass";
import { ItemCard, type CardShape } from "./ItemCard";

export type Viewer = { state: "loading" } | { state: "out" } | { state: "in"; fuel: number };

// The dearer the section, the bigger its cards.
type Layout = { grid: string; sizes: string; wide?: { shape: CardShape; span: string; sizes: string } };
const LAYOUT: Record<string, Layout> = {
  "snack-cart": {
    grid: "grid-cols-2 md:grid-cols-4",
    sizes: "(min-width: 768px) 260px, 45vw",
  },
  "carry-on": {
    grid: "grid-cols-2 md:grid-cols-4",
    wide: { shape: "wide", span: "col-span-2", sizes: "(min-width: 768px) 260px, 45vw" },
    sizes: "(min-width: 768px) 260px, 45vw",
  },
  "checked-bag": {
    grid: "grid-cols-2 md:grid-cols-4",
    wide: { shape: "wide", span: "col-span-2", sizes: "(min-width: 768px) 260px, 45vw" },
    sizes: "(min-width: 768px) 260px, 45vw",
  },
  "first-class": {
    // Dense, so a small card fills the space a wide one leaves behind.
    grid: "sm:grid-flow-dense sm:grid-cols-2 lg:grid-cols-3",
    wide: { shape: "wide-sm", span: "sm:col-span-2", sizes: "(min-width: 640px) 440px, 90vw" },
    sizes: "(min-width: 1024px) 350px, (min-width: 640px) 45vw, 90vw",
  },
  "oversized-baggage": {
    grid: "sm:grid-cols-2 lg:grid-cols-3",
    // A whole row, so the last item doesn't leave a gap.
    wide: { shape: "wide-sm", span: "sm:col-span-full", sizes: "(min-width: 640px) 640px, 90vw" },
    sizes: "(min-width: 1024px) 350px, (min-width: 640px) 45vw, 90vw",
  },
};

/** Everything on the shop page that depends on who is looking. */
export function ShopFloor({ viewer }: { viewer: Viewer }) {
  return (
    <div className="space-y-12">
      <GoalPass viewer={viewer} />
      {SHOP.map((section) => (
        <Section key={section.id} section={section} viewer={viewer} />
      ))}
    </div>
  );
}

function Section({ section, viewer }: { section: ShopSection; viewer: Viewer }) {
  const layout = LAYOUT[section.id];
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-6">
      {/* An airport sign: the gate letter in yellow, the rest on black. */}
      <div className="flex items-stretch overflow-hidden rounded-lg bg-hc-dark text-white">
        <span
          aria-hidden
          className="grid w-12 shrink-0 place-items-center bg-hc-yellow font-mono text-2xl font-semibold text-hc-dark"
        >
          {section.gate}
        </span>
        <h2 id={`${section.id}-title`} className="px-4 py-2.5 font-mono text-xl font-semibold">
          {section.name}
        </h2>
      </div>
      <ul className={cx("mt-3 grid gap-3", layout.grid)}>
        {section.items.map((item) => {
          const wide = item.wide ? layout.wide : undefined;
          return (
            <ItemCard
              key={item.id}
              item={item}
              viewer={viewer}
              sizes={wide?.sizes ?? layout.sizes}
              shape={wide?.shape}
              className={wide?.span}
            />
          );
        })}
      </ul>
    </section>
  );
}
