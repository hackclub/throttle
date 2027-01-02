import { ItemPicture } from "@/components/shop/ItemPicture";
import { cx } from "@/components/ui/cx";
import type { ShopPicture } from "@/lib/shop";

/** Product photos come on white, so on the dark page they get a white card. */
export function Tile({ picture, sizes, className }: { picture: ShopPicture | null; sizes: string; className: string }) {
  return (
    <div className={cx("relative isolate shrink-0 overflow-hidden rounded-md bg-[#fff] text-[#17171d]", className)}>
      {/* Painted lettering has a smallest size that doesn't fit a thumbnail. */}
      <div className={cx("@container absolute inset-1", picture?.kind === "tail" && "[&_span>span]:!text-[0.5rem]")}>{picture && <ItemPicture picture={picture} sizes={sizes} />}</div>
    </div>
  );
}
