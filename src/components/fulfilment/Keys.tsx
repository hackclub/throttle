"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** J and K move through the queue, B buys, C copies the address. */
export function Keys({ current, prev, next }: { current: string; prev: string | null; next: string | null }) {
  const router = useRouter();
  // Keeps the chosen order in view in the queue, which scrolls on its own.
  useEffect(() => {
    document.querySelector(`[data-queue="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e.target)) return;
      const key = e.key.toLowerCase();
      // Pages kept hidden for the back button are still in the document, so only press what's on screen.
      const press = (selector: string) =>
        [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.offsetParent !== null)?.click();
      if (key === "j" && next) router.push(next);
      else if (key === "k" && prev) router.push(prev);
      else if (key === "b") press("[data-buy]");
      else if (key === "c") press("[data-copy-all]");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prev, next]);
  return null;
}
