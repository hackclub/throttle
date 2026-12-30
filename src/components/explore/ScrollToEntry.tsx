"use client";

import { useEffect } from "react";

/** The journal streams in after the browser has already looked for #entry-..., so jump there once it's here. */
export function ScrollToEntry() {
  useEffect(() => {
    if (location.hash.startsWith("#entry-")) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return null;
}
