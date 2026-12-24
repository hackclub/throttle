"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { cancelOwnOrder } from "@/app/(workspace)/shop/actions";
import { Button } from "@/components/ui/Button";

export function CancelOrder({ orderId, item, fuel }: { orderId: string; item: string; fuel: number }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        Cancel<span className="sr-only"> the {item} order</span>
      </Button>
    );
  }
  return (
    <form action={cancelOwnOrder} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="orderId" value={orderId} />
      <span>Cancel this and get {fuel.toLocaleString("en-US")} fuel back?</span>
      <ConfirmButton />
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Keep it
      </Button>
    </form>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" size="sm" disabled={pending}>
      Cancel order
    </Button>
  );
}
