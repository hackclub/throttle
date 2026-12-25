"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Shown to the owner: what others can see, and a button to copy the link. */
export function ShareBar({ projectId, journalPublic }: { projectId: string; journalPublic: boolean }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/projects/${projectId}`);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button variant="secondary" size="sm" onClick={copy}>
        {copied === "yes" ? "Link copied" : "Copy link"}
      </Button>
      <p className="text-sm text-hc-muted" aria-live="polite">
        {copied === "failed"
          ? "Couldn't copy it. Copy the link from your address bar instead."
          : journalPublic
            ? "Anyone with the link can see this page and your journal. Lapses, Hackatime and reviews stay private."
            : "Anyone with the link can see this page, but not your journal, Lapses or reviews."}
      </p>
    </div>
  );
}
