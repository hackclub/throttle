import Image from "next/image";
import { cx } from "@/components/ui/cx";
import type { ShopPicture } from "@/lib/shop";

/** Fills its (relative) parent. Decorative: the item's name is always next to it. */
export function ItemPicture({ picture, sizes }: { picture: ShopPicture; sizes: string }) {
  if (picture.kind === "tail") {
    return (
      <span aria-hidden className="absolute inset-0 grid place-items-center">
        <span className="whitespace-pre bg-hc-red px-[0.6em] py-[0.35em] text-center font-mono text-[clamp(0.75rem,14cqw,1.75rem)] font-semibold leading-none text-white">
          {picture.text}
        </span>
      </span>
    );
  }
  if (picture.kind === "scene") {
    const [scale, x, y] = picture.zoom ?? [];
    return (
      <span className="absolute inset-0 overflow-hidden rounded-sm">
        <Image
          src={picture.src}
          alt=""
          fill
          sizes={sizes}
          className="object-cover mix-blend-multiply"
          style={scale ? { transform: `scale(${scale})`, transformOrigin: `${x} ${y}` } : undefined}
        />
      </span>
    );
  }
  return (
    <Image
      src={picture.src}
      alt=""
      fill
      sizes={sizes}
      unoptimized={picture.kind === "photo" && picture.unoptimized}
      className={cx(
        "object-contain",
        // Product photos come on white. Multiply drops the white into the paper.
        picture.kind === "photo" && "mix-blend-multiply",
        picture.kind === "photo" && picture.brighten && "brightness-110",
        picture.kind === "art" && picture.sticker && "sticker -rotate-6 p-[6%]",
      )}
    />
  );
}
