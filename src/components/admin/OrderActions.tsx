"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  cancelAndRefund,
  findSellersAgain,
  markDelivered,
  markFulfilled,
  removeOrder,
  saveTracking,
  undoFulfilled,
  undoOrdered,
} from "@/app/(workspace)/admin/fulfilment/actions";
import type { FulfilState } from "@/app/(workspace)/admin/fulfilment/form-state";
import { useFlash } from "@/components/fulfilment/Flash";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { FormError } from "./FormError";

function Submit({
  children,
  variant = "secondary",
  label,
}: {
  children: string;
  variant?: "primary" | "secondary" | "ghost";
  /** The full name, when the words on the button don't say which order. */
  label?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant} disabled={pending} aria-label={label}>
      {pending ? "Saving…" : children}
    </Button>
  );
}

type Moving = { orderId: string; nextHref: string; nextFocus: string };

/** Nothing to buy: digital things and shop grants. */
export function DoneForm({ orderId, nextHref, nextFocus }: Moving) {
  const flash = useFlash();
  return (
    <form
      action={async (data) => {
        await markFulfilled(data);
        flash.done(
          {
            message: `Order #${orderId} marked as done.`,
            undo: { action: undoFulfilled, orderId, back: `/admin/fulfilment?order=${orderId}` },
          },
          nextHref,
          nextFocus,
        );
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Input
        name="note"
        autoComplete="off"
        maxLength={500}
        aria-label="Message for the maker"
        placeholder="Message for them (optional)"
        className="h-10 min-w-0 flex-1 basis-56 py-0"
      />
      <Button type="submit">Mark as done</Button>
    </form>
  );
}

export function CancelOrderForm({ orderId, fuel, nextHref, nextFocus }: Moving & { fuel: number }) {
  const [asking, setAsking] = useState(false);
  const flash = useFlash();
  if (!asking) {
    return (
      <Button variant="ghost" size="sm" className="text-hc-muted" onClick={() => setAsking(true)}>
        Cancel order
      </Button>
    );
  }
  return (
    <form
      action={async (data) => {
        await cancelAndRefund(data);
        flash.done({ message: `Order #${orderId} cancelled and refunded.` }, nextHref, nextFocus);
      }}
      className="flex w-full flex-wrap items-center gap-2"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Input
        name="note"
        autoFocus
        autoComplete="off"
        maxLength={500}
        aria-label="Why you're cancelling it"
        placeholder="Why? They'll see this"
        className="h-8 min-w-0 flex-1 basis-56 py-0"
      />
      <Submit>{`Cancel and refund ${fuel.toLocaleString("en-US")} fuel`}</Submit>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
        Go back
      </Button>
    </form>
  );
}

export function SearchAgain({
  orderId,
  primary,
  label = "Search again",
}: {
  orderId: string;
  primary?: boolean;
  label?: string;
}) {
  return (
    <form action={findSellersAgain}>
      <input type="hidden" name="orderId" value={orderId} />
      <Searching label={label} primary={primary} />
    </form>
  );
}

function Searching({ label, primary }: { label: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={primary ? "primary" : "secondary"} size="sm" disabled={pending}>
      {pending ? "Starting…" : label}
    </Button>
  );
}

/** For when we couldn't tell the country from what they typed. */
export function CountryPicker({
  orderId,
  countries,
}: {
  orderId: string;
  countries: { code: string; name: string }[];
}) {
  return (
    <form action={findSellersAgain} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="min-w-0 flex-1 basis-48">
        <Select name="country" required defaultValue="" aria-label="Country to ship to">
          <option value="" disabled>
            Pick the country
          </option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>
      <Searching label="Find sellers" primary />
    </form>
  );
}

export function Arrived({ orderId }: { orderId: string }) {
  const flash = useFlash();
  return (
    <form
      action={async (data) => {
        await markDelivered(data);
        flash.done(
          {
            message: `Order #${orderId} marked as delivered.`,
            undo: { action: undoFulfilled, orderId, back: "/admin/fulfilment?filter=ordered" },
          },
          "/admin/fulfilment?filter=ordered",
          "list",
        );
      }}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <Submit label={`It arrived, order ${orderId}`}>It arrived</Submit>
    </form>
  );
}

export function UndoOrdered({ orderId }: { orderId: string }) {
  return (
    <form action={undoOrdered}>
      <input type="hidden" name="orderId" value={orderId} />
      <Submit variant="ghost" label={`Undo, order ${orderId} back to To order`}>
        Undo
      </Submit>
    </form>
  );
}

export function TrackingForm({ orderId }: { orderId: string }) {
  const [state, action] = useActionState<FulfilState, FormData>(saveTracking, {});
  return (
    <form action={action} className="space-y-1">
      <div className="flex gap-2">
        <input type="hidden" name="orderId" value={orderId} />
        <Input
          name="trackingUrl"
          type="url"
          required
          autoComplete="off"
          aria-label={`Tracking link for order ${orderId}`}
          placeholder="Paste a tracking link"
          className="h-8 min-w-0 flex-1 py-0"
        />
        <Submit>Save</Submit>
      </div>
      <FormError>{state.error}</FormError>
    </form>
  );
}

export function UndoFulfilled({ orderId }: { orderId: string }) {
  return (
    <form action={undoFulfilled}>
      <input type="hidden" name="orderId" value={orderId} />
      <Submit variant="ghost" label={`Undo, order ${orderId}`}>
        Undo
      </Submit>
    </form>
  );
}

/** For test orders. Asks once more, because it can't be undone. */
export function DeleteOrder({ orderId, refund }: { orderId: string; refund: number }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setAsking(true)} aria-label={`Delete order ${orderId}`}>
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
      <Button variant="ghost" size="sm" autoFocus onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </form>
  );
}
