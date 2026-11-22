"use client";

import { useEffect, useRef } from "react";

/**
 * Muted looping clip. It only autoplays when the visitor hasn't asked for
 * reduced motion; otherwise it sits on its poster until they press play.
 * autoPlay is switched on after mount (not in the server HTML), so a
 * reduced-motion visitor never sees it start before the check runs.
 */
export function ShowcaseVideo({
  src,
  poster,
  label,
  className,
}: {
  src: string;
  poster: string;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    video.muted = true;
    video.autoplay = true;
    // The autoplay attribute is only read while loading, so start it by hand too.
    video.play().catch(() => {});
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      aria-label={label}
      muted
      loop
      playsInline
      autoPlay={false}
      preload="metadata"
      controls
      className={className}
    />
  );
}
