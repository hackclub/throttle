"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY = 3000;
const GIVE_UP = 3 * 60 * 1000;

/** Rendered only while something on screen is searching. `searches` restarts the clock when a new one begins. */
export function Poll({ searches }: { searches: string }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > GIVE_UP) clearInterval(timer);
      else if (document.visibilityState === "visible") router.refresh();
    }, EVERY);
    return () => clearInterval(timer);
  }, [router, searches]);
  return null;
}
