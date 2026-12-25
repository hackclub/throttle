"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { AirtableField } from "@/lib/justification";

/** An approved review, ready to paste into Airtable one field at a time. */
export function AirtableText({ fields, missingFeatures }: { fields: AirtableField[]; missingFeatures: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);

  async function copy({ name, value }: AirtableField) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(name);
      setTimeout(() => setCopied((c) => (c === name ? null : c)), 1500);
    } catch {
      window.prompt("Copy this:", value);
    }
  }

  return (
    <details className="rounded-lg border border-line">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-hc-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40">
        Text for Airtable
      </summary>
      <div className="divide-y divide-line border-t border-line">
        {missingFeatures && (
          <p className="px-3 py-2.5 text-sm text-cherry">
            This review has no technical features. Airtable needs them, so write those yourself.
          </p>
        )}
        {fields.map((f) => (
          <div key={f.name} className="space-y-1.5 px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-hc-muted">{f.name}</p>
              <Button variant="secondary" size="sm" onClick={() => copy(f)} aria-label={`Copy ${f.name}`}>
                {copied === f.name ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-sm break-words whitespace-pre-line text-hc-dark">{f.value}</p>
          </div>
        ))}
      </div>
    </details>
  );
}
