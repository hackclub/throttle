"use client";

import { useEffect, useRef } from "react";

/** A thin line along the top of the window showing how far into `target` you've read. */
export function ReadingProgress({ target }: { target: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = document.getElementById(target);
      if (!el || !bar.current) return;
      const { top, height } = el.getBoundingClientRect();
      const done = Math.min(1, Math.max(0, -top / Math.max(1, height - window.innerHeight)));
      bar.current.style.transform = `scaleX(${done})`;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [target]);
  return (
    <div
      ref={bar}
      aria-hidden
      style={{ transform: "scaleX(0)" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-30 h-0.5 origin-left bg-hc-red motion-reduce:hidden"
    />
  );
}
