"use client";

import { useEffect } from "react";
import { clearGoal } from "./goal";

/** Shown right after ordering. If it was one of their goals, they've reached it. */
export function OrderPlaced({ orderId, itemId, item }: { orderId: string; itemId: string; item: string }) {
  useEffect(() => clearGoal(itemId), [itemId]);
  return (
    <p role="status" className="rounded-lg border border-hc-green bg-hc-green/15 px-5 py-4">
      <strong>{item} is yours!</strong> its order #{orderId}, we&apos;ll DM you on Slack when its sent
    </p>
  );
}
