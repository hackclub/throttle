"use client";

import { useEffect } from "react";

/** The journal streams in after the page loads, so the browser's own jump to #entry-... can miss it. */
export function ScrollToEntry() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith("entry-")) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);
  return null;
}
