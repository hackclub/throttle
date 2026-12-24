"use client";

import { useEffect } from "react";
import { clearGoal } from "./goal";

/** Shown right after ordering. If it was their goal, they've reached it. */
export function OrderPlaced({ orderId, itemId, item }: { orderId: string; itemId: string; item: string }) {
  useEffect(() => clearGoal(itemId), [itemId]);
  return (
    <p role="status" className="rounded-lg border border-hc-green bg-hc-green/15 px-5 py-4">
      <strong>{item} is yours!</strong> That&apos;s order #{orderId}. We&apos;ll DM you on Slack when it&apos;s sent.
    </p>
  );
}
