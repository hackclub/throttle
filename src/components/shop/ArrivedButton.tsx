"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { confirmArrived } from "@/app/(workspace)/shop/actions";
import { Button } from "@/components/ui/Button";

/** Asks once more, since a tap by accident would say we're done with it. */
export function ArrivedButton({ orderId, item }: { orderId: string; item: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
        it arrived<span className="sr-only">, the {item}</span>
      </Button>
    );
  }
  return (
    <form action={confirmArrived} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="orderId" value={orderId} />
      <span>got it in your hands?</span>
      <Confirm />
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        not yet
      </Button>
    </form>
  );
}

function Confirm() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" autoFocus disabled={pending}>
      yes, it&apos;s here
    </Button>
  );
}
