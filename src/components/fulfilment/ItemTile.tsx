import { ItemPicture } from "@/components/shop/ItemPicture";
import { cx } from "@/components/ui/cx";
import type { ShopItem } from "@/lib/shop";

/** Product photos come on white and blend into it, so on the dark pages they get a light card. */
export function ItemTile({ item, sizes, className }: { item: ShopItem | null; sizes: string; className: string }) {
  return (
    <div className={cx("relative isolate shrink-0 overflow-hidden rounded-md bg-[#fff]", className)}>
      <div className="@container absolute inset-1">{item && <ItemPicture picture={item.picture} sizes={sizes} />}</div>
    </div>
  );
}
