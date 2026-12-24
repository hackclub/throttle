"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { orderItem } from "@/app/(workspace)/shop/actions";
import {
  MAX_NOTE_CHARS,
  type OrderState,
  type ShippingAddress,
} from "@/app/(workspace)/shop/form-state";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field, Input, Textarea, describedBy } from "@/components/ui/Field";

type AddressField = {
  key: keyof ShippingAddress;
  label: string;
  autoComplete: string;
  hint?: string;
  type?: string;
  /** Takes the whole row. */
  wide?: boolean;
};

const ADDRESS_FIELDS: AddressField[] = [
  { key: "name", label: "Full name", autoComplete: "name", wide: true },
  { key: "line1", label: "Street address", autoComplete: "address-line1", wide: true },
  { key: "line2", label: "Apartment, floor or building (optional)", autoComplete: "address-line2", wide: true },
  { key: "city", label: "City or town", autoComplete: "address-level2" },
  { key: "region", label: "State or province (if you have one)", autoComplete: "address-level1" },
  { key: "postalCode", label: "Postal code (if you have one)", autoComplete: "postal-code" },
  { key: "country", label: "Country", autoComplete: "country-name" },
  {
    key: "phone",
    label: "Phone number",
    autoComplete: "tel",
    type: "tel",
    hint: "With your country code, like +1. The courier needs it.",
    wide: true,
  },
];

type Props = {
  itemKey: string;
  price: number;
  /** One per order, so pressing the button twice doesn't buy it twice. */
  requestKey: string;
  /** Null for things we don't ship. */
  address: { saved: ShippingAddress | null; notice: string | null; importHref: string | null } | null;
  /** Something we have to ask to send this item. */
  ask: string | null;
};

export function OrderForm({ itemKey, price, requestKey, address, ask }: Props) {
  const [state, formAction, pending] = useActionState<OrderState, FormData>(orderItem, {});
  const form = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  // Submitting by hand skips React's form reset, so errors don't wipe the address.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form
      ref={form}
      onSubmit={onSubmit}
      noValidate
      className="space-y-6 rounded-lg border border-line bg-white px-5 py-6 sm:px-6"
    >
      <input type="hidden" name="item" value={itemKey} />
      <input type="hidden" name="price" value={price} />
      <input type="hidden" name="requestKey" value={requestKey} />

      {address && (
        <fieldset className="space-y-4">
          <legend className="font-mono text-lg font-semibold">Where should we send it?</legend>
          <p className="text-sm text-hc-dark/80">
            Only you and the Throttle admins can see this, and we only use it to send your order.
          </p>
          {address.importHref && (
            // A plain link, because it leaves for Hack Club Auth.
            <a href={address.importHref} className={buttonClass({ variant: "secondary", size: "sm" })}>
              Use my Hack Club address
            </a>
          )}
          {address.notice && (
            <p role="status" className="text-sm font-medium">
              {address.notice}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {ADDRESS_FIELDS.map(({ key, label, hint, wide, ...input }) => (
              <Field
                key={key}
                label={label}
                htmlFor={key}
                hint={hint}
                error={errors[key]}
                className={wide ? "sm:col-span-2" : undefined}
              >
                <Input
                  id={key}
                  name={key}
                  defaultValue={address.saved?.[key]}
                  maxLength={120}
                  invalid={!!errors[key]}
                  aria-describedby={describedBy(key, { hint, error: errors[key] })}
                  {...input}
                />
              </Field>
            ))}
          </div>
        </fieldset>
      )}

      <Field
        label={ask ?? "Anything we should know? (optional)"}
        htmlFor="note"
        error={errors.note}
      >
        <Textarea
          id="note"
          name="note"
          rows={2}
          maxLength={MAX_NOTE_CHARS}
          className="min-h-20"
          invalid={!!errors.note}
          aria-describedby={describedBy("note", { error: errors.note })}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
        {state.error && (
          <p role="alert" className="mr-auto text-sm text-cherry">
            {state.error}
          </p>
        )}
        <Button href="/shop" variant="secondary">
          Back to the shop
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Ordering…" : `Order for ${price.toLocaleString("en-US")} fuel`}
        </Button>
      </div>
    </form>
  );
}
