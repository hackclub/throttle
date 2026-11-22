"use client";

import { useSyncExternalStore } from "react";
import { cx } from "@/components/ui/cx";

// Hack Club stickers. The first one is what the server renders, so it doubles
// as the no-JS fallback.
const STICKERS = [
  "/art/signin-orpheus.webp",
  "/art/stickers/airlines.webp",
  "/art/stickers/balloon-brigade.webp",
  "/art/stickers/card-flight.webp",
  "/art/stickers/construct-orpheus.webp",
  "/art/stickers/hackers-assemble.webp",
  "/art/stickers/soldering.webp",
] as const;

// Picked once per page load, then stable, so useSyncExternalStore sees the
// same snapshot on every read.
let picked: number | null = null;
function pick(): number {
  if (picked === null) picked = Math.floor(Math.random() * STICKERS.length);
  return picked;
}

const subscribe = () => () => {};

/**
 * A random sticker, shown like the sign-in art slot. Hydrates with the first
 * sticker and swaps to the random one right after, so there's no hydration
 * mismatch.
 */
export function RandomSticker({ className }: { className?: string }) {
  const index = useSyncExternalStore(subscribe, pick, () => 0);
  return (
    // Stickers are arbitrary sizes from public/, so a plain img is fine.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={STICKERS[index]}
      alt=""
      draggable={false}
      style={{ aspectRatio: "3/2" }}
      className={cx("w-full object-contain", className)}
    />
  );
}
