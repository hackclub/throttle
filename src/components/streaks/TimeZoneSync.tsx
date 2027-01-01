"use client";

import { useEffect, useRef } from "react";
import { saveTimeZone } from "@/app/(workspace)/hangar/actions";

/** Saves the browser's time zone when it isn't the saved one. Renders nothing. */
export function TimeZoneSync({ saved }: { saved: string | null }) {
  // Once per visit, so a zone the server spells differently can't loop.
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone === saved) return;
    sent.current = true;
    void saveTimeZone(zone);
  }, [saved]);
  return null;
}
