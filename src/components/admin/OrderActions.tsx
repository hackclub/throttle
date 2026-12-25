"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import {
  cancelAndRefund,
  markFulfilled,
  removeOrder,
  undoFulfilled,
} from "@/app/(workspace)/admin/fulfilment/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

function Submit({ children, variant }: { children: string; variant?: "primary" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant} disabled={pending}>
      {pending ? "Saving…" : children}
    </Button>
  );
}

/** Mark an order as fulfilled, or cancel it. What's typed in the box goes to the maker either way. */
export function PendingOrderActions({ orderId, fuel }: { orderId: string; fuel: number }) {
  const [cancelling, setCancelling] = useState(false);
  return (
    <form
      action={cancelling ? cancelAndRefund : markFulfilled}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Input
        name="note"
        autoComplete="off"
        maxLength={500}
        aria-label={cancelling ? "Why you're cancelling it" : "Tracking number or message for the maker"}
        placeholder={cancelling ? "Why? They'll see this" : "Tracking number or message (optional)"}
        className="h-8 min-w-0 flex-1 basis-56 py-0"
      />
      {cancelling ? (
        <>
          <Submit>{`Cancel and refund ${fuel.toLocaleString("en-US")} fuel`}</Submit>
          <Button variant="ghost" size="sm" onClick={() => setCancelling(false)}>
            Go back
          </Button>
        </>
      ) : (
        <>
          <Submit>Mark as fulfilled</Submit>
          <Button variant="ghost" size="sm" onClick={() => setCancelling(true)}>
            Cancel order
          </Button>
        </>
      )}
    </form>
  );
}

export function UndoFulfilled({ orderId }: { orderId: string }) {
  return (
    <form action={undoFulfilled}>
      <input type="hidden" name="orderId" value={orderId} />
      <Submit variant="secondary">Undo</Submit>
    </form>
  );
}

/** For test orders. Asks once more, because it can't be undone. */
export function DeleteOrder({ orderId, refund }: { orderId: string; refund: number }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
        Delete
      </Button>
    );
  }
  return (
    <form action={removeOrder} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <Submit>
        {refund > 0 ? `Delete for good and refund ${refund.toLocaleString("en-US")} fuel` : "Delete for good"}
      </Submit>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </form>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard blocked: the text is right there to select.
        }
      }}
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}
