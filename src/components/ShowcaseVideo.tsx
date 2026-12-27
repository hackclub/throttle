"use client";

import { useEffect, useRef } from "react";

/**
 * Muted looping clip. It loads and plays once it's on screen, and pauses when it
 * isn't, so people who never scroll down don't download it. It only autoplays when the visitor hasn't asked for
 * reduced motion; otherwise it sits on its poster until they press play.
 * That's checked after mount, so a reduced-motion visitor never sees it start.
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
    // Only what we paused starts again, not a clip the visitor stopped.
    let ours = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (ours) video.play().catch(() => {});
        ours = false;
      } else if (!video.paused) {
        ours = true;
        video.pause();
      }
    });
    observer.observe(video);
    return () => observer.disconnect();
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
      preload="none"
      controls
      className={className}
    />
  );
}
