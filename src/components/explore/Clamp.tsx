"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** About eight lines of text, with a soft fade at the bottom only when something is cut off. */
export function Clamp({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const check = () => box.toggleAttribute("data-cut", box.scrollHeight > box.clientHeight + 1);
    const observer = new ResizeObserver(check);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    check();
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className="max-h-[12.5rem] overflow-clip data-cut:[mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
    >
      {children}
    </div>
  );
}
