"use client";

import Image from "next/image";
import { useState } from "react";
import type { PictureSource } from "@/lib/picture-src";

/** Fills its (relative, bg-mist) parent. If there's nothing to show, the plain background is the placeholder. */
export function Picture({
  source,
  alt,
  sizes,
  eager,
}: {
  source: PictureSource | null;
  alt: string;
  sizes: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  if (!source || failed === source.src) return null;
  return (
    <Image
      src={source.src}
      unoptimized={source.unoptimized}
      alt={alt}
      fill
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      onError={() => setFailed(source.src)}
      className="object-cover"
    />
  );
}
