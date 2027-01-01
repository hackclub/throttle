import { ItemPicture } from "@/components/shop/ItemPicture";
import { cx } from "@/components/ui/cx";
import { findShopItem } from "@/lib/shop";

/** Product photos come on white and blend into it, so on the dark pages they get a light card. */
export function ItemTile({ itemId, sizes, className }: { itemId: string; sizes: string; className: string }) {
  const item = findShopItem(itemId);
  return (
    <div className={cx("relative isolate shrink-0 overflow-hidden rounded-md bg-[#fff]", className)}>
      <div className="@container absolute inset-1">{item && <ItemPicture picture={item.picture} sizes={sizes} />}</div>
    </div>
  );
}
