"use client";

import { startTransition, useState, type ReactNode } from "react";
import {
  markGrantSent,
  markOrdered,
  startBuying,
  undoFulfilled,
  undoOrdered,
} from "@/app/(workspace)/admin/fulfilment/actions";
import type { FulfilState } from "@/app/(workspace)/admin/fulfilment/form-state";
import { FormError } from "@/components/admin/FormError";
import { Button, buttonClass } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import {
  MAX_CENTS_PER_HOUR,
  centsPerHour,
  grantCents,
  pickOptions,
  suggestRoute,
  totalCents,
  type Pick,
  type SellerOption,
} from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { CopyField, CopyText } from "./CopyField";
import { useFlash } from "./Flash";
import { OptionRow } from "./OptionRow";
import { perHour } from "./view";

export type Destination = {
  /** [label, value], the parts a checkout asks for one at a time. */
  fields: [string, string][];
  /** All of it, the way you'd write it on a package. */
  all: string;
};

type Props = {
  order: { id: string; itemName: string; fuel: number; country: string | null; countryName: string; email: string };
  options: SellerOption[];
  /** Null when we can't read what they typed anymore. */
  address: Destination | null;
  /** "Ari opened a seller's page 5 min ago", when someone else is on it. */
  someoneElse: string | null;
  /** We opened a seller's page earlier, so saying we ordered it is the next thing. */
  iOpened: boolean;
  nextHref: string;
  nextFocus: string;
  /** Shown where the sellers would be when there are none yet. */
  notice?: ReactNode;
  /** "We found 5 sellers", and searching again. */
  found?: ReactNode;
  /** No shop sells it, so we post it ourselves. */
  selfSend?: boolean;
};

const PICK_LABEL: Record<Pick, string> = { best: "Best pick", trusted: "Most trusted", cheapest: "Cheapest" };

const dollars = (cents: number) => (cents / 100).toFixed(2);

export function BuyPanel({ order, options, address, someoneElse, iOpened, nextHref, nextFocus, notice, found, selfSend }: Props) {
  const picks = pickOptions(options);
  const route = suggestRoute(options, order.fuel);
  const byId = new Map<string, { option: SellerOption; labels: string[] }>();
  for (const key of ["best", "trusted", "cheapest"] as const) {
    const option = picks[key];
    if (!option) continue;
    const entry = byId.get(option.id) ?? { option, labels: [] };
    entry.labels.push(PICK_LABEL[key]);
    byId.set(option.id, entry);
  }
  const shown = [...byId.values()];
  // The ones we could buy first, by price. The ones we can't go last.
  const blocked = (o: SellerOption) => o.shipsToCountry === "no" || o.inStock === false;
  const rest = options
    .filter((o) => !byId.has(o.id))
    .sort((a, b) => Number(blocked(a)) - Number(blocked(b)) || totalCents(a) - totalCents(b))
    .map((option) => ({ option, labels: [] as string[] }));

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [opened, setOpened] = useState(iOpened);
  const [mode, setMode] = useState<"seller" | "grant" | "elsewhere" | null>(null);
  const picked = options.find((o) => o.id === pickedId) ?? picks.best ?? null;
  const grantFirst = route?.via === "grant";
  const view = mode ?? (grantFirst && !pickedId ? "grant" : "seller");

  function buy(option: SellerOption) {
    setPickedId(option.id);
    setMode("seller");
    setOpened(true);
    const data = new FormData();
    data.set("orderId", order.id);
    // Not waited for: the seller's page opens either way.
    startTransition(() => startBuying(data));
  }

  const expanded = showAll || shown.length === 0;
  const rows = expanded ? [...shown, ...rest] : shown;

  if (selfSend) {
    return (
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-balance">No shop sells this one, so send it yourself.</h3>
        <div className="@container">
          <div className="grid items-start gap-x-8 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <ShipTo address={address} />
            <OrderedForm order={order} option={null} selfSend primary nextHref={nextHref} nextFocus={nextFocus} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section aria-label="Where to buy" className="space-y-2">
        {/* First, so an order that looks right takes one look and one click. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {route && <Sentence route={route} order={order} options={options} />}
          {view === "seller" && picked && (
            <a
              href={picked.url}
              target="_blank"
              rel="noopener noreferrer"
              data-buy
              onClick={() => buy(picked)}
              onAuxClick={(e) => e.button === 1 && buy(picked)}
              className={buttonClass({
                variant: someoneElse || opened ? "secondary" : "primary",
                className: "h-auto! min-h-11 w-full py-2 text-base! whitespace-normal! text-center sm:w-auto sm:max-w-72 sm:shrink-0",
              })}
            >
              <span className="min-w-0 break-words">
                {someoneElse ? "Buy anyway from" : "Buy from"} {picked.seller}
              </span>
              <Icon name="external" className="shrink-0" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
        {someoneElse && view === "seller" && (
          <p role="alert" className="flex gap-2 text-sm">
            <Icon name="alert" className="mt-0.5 shrink-0 text-hc-orange" />
            <span>{someoneElse}. Check with them before you pay.</span>
          </p>
        )}
        {notice}
        {rows.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {rows.map(({ option, labels }) => (
              <OptionRow
                key={option.id}
                option={option}
                labels={labels}
                fuel={order.fuel}
                countryName={order.countryName}
                lead={option.id === picks.best?.id}
                chosen={view === "seller" && option.id === picked?.id}
                onBuy={blocked(option) ? undefined : () => buy(option)}
              />
            ))}
          </ul>
        )}
        {(options.length > 0 || found) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {found}
            {shown.length > 0 && rest.length > 0 && (
              <Button variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                {showAll ? "Show fewer" : `Show ${rest.length} more`}
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="@container">
        <div className="grid items-start gap-x-8 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <section aria-label="Buy it" className="min-w-0 space-y-3">
            {view === "grant" ? (
              <GrantForm
                order={order}
                options={options}
                nextHref={nextHref}
                nextFocus={nextFocus}
              />
            ) : (
              <>
                {(view === "elsewhere" || picked) && (
                  <OrderedForm
                    // Starts over when the choice changes, so the price is that seller's.
                    key={view === "elsewhere" ? "elsewhere" : picked?.id}
                    order={order}
                    option={view === "elsewhere" ? null : picked}
                    primary={opened || (view === "elsewhere" && options.length > 0)}
                    nextHref={nextHref}
                    nextFocus={nextFocus}
                  />
                )}
              </>
            )}
            <div className="flex flex-wrap gap-x-1 border-t border-line pt-2">
              {view !== "seller" && (
                <Switch onClick={() => setMode("seller")}>
                  {picked ? `Buy from ${picked.seller} instead` : "Back"}
                </Switch>
              )}
              {view !== "grant" && <Switch onClick={() => setMode("grant")}>Send an HCB grant instead</Switch>}
              {view !== "elsewhere" && <Switch onClick={() => setMode("elsewhere")}>Bought it somewhere else</Switch>}
            </div>
          </section>

          <ShipTo address={address} />
        </div>
      </div>
    </div>
  );
}

function Switch({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="h-auto min-h-8 py-1 text-left text-hc-muted whitespace-normal!" onClick={onClick}>
      {children}
    </Button>
  );
}

function Sentence({
  route,
  order,
  options,
}: {
  route: NonNullable<ReturnType<typeof suggestRoute>>;
  order: Props["order"];
  options: SellerOption[];
}) {
  const { best, cheapest } = pickOptions(options);
  const where = order.countryName;
  const grant = formatUSD(grantCents(order.fuel));
  let text: string;
  if (route.via === "seller" && best) {
    text = `Buy it from ${best.seller}, ${formatUSD(totalCents(best))} to ${where}${
      best.shippingCents === null ? " before shipping" : ""
    }.${best.shipsToCountry === "unknown" ? " Check that it ships there." : ""}`;
  } else if (route.via === "grant" && route.why === "over_budget" && best) {
    const itemAlone = best.itemCents > (order.fuel / 10) * MAX_CENTS_PER_HOUR;
    text = `${itemAlone ? "It costs more than it's worth." : "Shipping it there costs more than it's worth."} Send a ${grant} HCB grant instead.`;
  } else {
    text = `Nobody ${cheapest ? "we trust " : ""}can send it to ${where}. Send a ${grant} HCB grant instead.`;
  }
  return <h3 className="text-lg font-bold text-balance break-words">{text}</h3>;
}

function ShipTo({ address }: { address: Destination | null }) {
  return (
    <section aria-label="Ship to" className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold">
          Ship to <Hint>C</Hint>
        </h3>
        {address && (
          <CopyText text={address.all} data-copy-all>
            Copy all
          </CopyText>
        )}
      </div>
      {address ? (
        <div className="-mx-2 divide-y divide-line/60 text-sm">
          {address.fields.map(([label, value]) => (
            <CopyField key={label} label={label} value={value} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-cherry">We can&apos;t read this address anymore. Ask them for it again.</p>
      )}
    </section>
  );
}

/** A key that does the same thing. Only where there's a keyboard to press it. */
export function Hint({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden
      className="ml-1 hidden rounded border border-line px-1 font-mono text-[11px] font-normal text-hc-muted pointer-fine:inline"
    >
      {children}
    </kbd>
  );
}

type FormProps = { order: Props["order"]; nextHref: string; nextFocus: string };

function OrderedForm({
  order,
  option,
  primary,
  nextHref,
  nextFocus,
  selfSend,
}: FormProps & { option: SellerOption | null; primary: boolean; selfSend?: boolean }) {
  const flash = useFlash();
  const [cost, setCost] = useState(option ? dollars(totalCents(option)) : "");
  const [typed, setTyped] = useState(false);
  const [seller, setSeller] = useState("");
  const [sellerUrl, setSellerUrl] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<FulfilState>({});

  // A search that finishes while we're here can change the price. Follow it until they type.
  const value = !typed && option ? dollars(totalCents(option)) : cost;
  const cents = Math.round(Number(value) * 100);
  const hourly = value.trim() && cents >= 0 ? centsPerHour(cents, order.fuel) : null;
  const over = hourly !== null && hourly > MAX_CENTS_PER_HOUR;
  const id = (name: string) => `${name}-${order.id}`;

  return (
    <form
      aria-label={selfSend ? "I sent it" : "I ordered it"}
      className="space-y-2.5"
      action={async (data) => {
        setBusy(true);
        const result = await markOrdered({}, data);
        setBusy(false);
        setState(result);
        if (!result.done) return;
        flash.done(
          {
            message: `Order #${order.id} is on its way.`,
            undo: { action: undoOrdered, orderId: order.id, back: `/admin/fulfilment?order=${order.id}` },
          },
          nextHref,
          nextFocus,
        );
      }}
    >
      <input type="hidden" name="orderId" value={order.id} />
      {option ? (
        <>
          <input type="hidden" name="seller" value={option.seller} />
          <input type="hidden" name="sellerUrl" value={option.url} />
        </>
      ) : selfSend ? null : (
        <div className="grid gap-2">
          <Input name="seller" aria-label="Seller" placeholder="Seller" maxLength={120} value={seller} onChange={(e) => setSeller(e.target.value)} />
          <Input name="sellerUrl" type="url" aria-label="Link to what you bought" placeholder="Link (optional)" value={sellerUrl} onChange={(e) => setSellerUrl(e.target.value)} />
        </div>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <div>
          <label htmlFor={id("cost")} className="mb-1 block text-sm font-medium">
            {selfSend ? "What sending it cost" : "Price paid, with shipping"}
          </label>
          <div className="flex items-center gap-1.5">
            <span aria-hidden className="text-hc-muted">
              $
            </span>
            <Input
              id={id("cost")}
              name="cost"
              required
              inputMode="decimal"
              pattern="[0-9]+([.][0-9]{1,2})?"
              title="Dollars, like 24.90"
              autoComplete="off"
              value={value}
              onChange={(e) => {
                setTyped(true);
                setCost(e.target.value);
              }}
              className="w-32 font-mono tabular-nums"
            />
          </div>
        </div>
        <p aria-live="polite" className={cx("pb-2 text-sm tabular-nums", over ? "font-bold text-cherry" : "text-hc-muted")}>
          {hourly === null
            ? selfSend
              ? "Type what postage came to"
              : "Type what you paid"
            : over
              ? `${perHour(hourly)}, ${formatUSD(hourly - MAX_CENTS_PER_HOUR)} over`
              : `${perHour(hourly)}, within ${formatUSD(MAX_CENTS_PER_HOUR)}`}
        </p>
      </div>
      {option && option.shippingCents === null && !typed && (
        <p className="text-sm text-hc-muted">The page didn&apos;t show shipping. Add it to the price.</p>
      )}
      <div className="grid gap-2">
        <Input name="trackingUrl" type="url" autoComplete="off" aria-label="Tracking link" placeholder="Tracking link (optional)" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} />
        <Input name="note" autoComplete="off" maxLength={500} aria-label="Message for the maker" placeholder="Message for them (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" variant={primary ? "primary" : "secondary"} disabled={busy} className="w-full">
        {busy ? "Saving…" : selfSend ? "I sent it" : "I ordered it"}
      </Button>
    </form>
  );
}

function GrantForm({ order, options, nextHref, nextFocus }: FormProps & { options: SellerOption[] }) {
  const flash = useFlash();
  const [amount, setAmount] = useState(dollars(grantCents(order.fuel)));
  const [edited, setEdited] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<FulfilState>({});
  const best = pickOptions(options).cheapest;
  const message =
    edited ??
    `Here's a $${amount} HCB grant for ${order.itemName} (Throttle order #${order.id}). Buy it from a shop that ships to you, then add the receipt on HCB.`;

  return (
    <form
      aria-label="Send an HCB grant"
      className="space-y-2.5"
      action={async (data) => {
        setBusy(true);
        const result = await markGrantSent({}, data);
        setBusy(false);
        setState(result);
        if (!result.done) return;
        flash.done(
          {
            message: `Grant for order #${order.id} recorded.`,
            undo: { action: undoFulfilled, orderId: order.id, back: `/admin/fulfilment?order=${order.id}` },
          },
          nextHref,
          nextFocus,
        );
      }}
    >
      <input type="hidden" name="orderId" value={order.id} />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`amount-${order.id}`} className="mb-1 block text-sm font-medium">
            Grant amount
          </label>
          <div className="flex items-center gap-1.5">
            <span aria-hidden className="text-hc-muted">
              $
            </span>
            <Input
              id={`amount-${order.id}`}
              name="amount"
              required
              inputMode="decimal"
              pattern="[0-9]+([.][0-9]{1,2})?"
              title="Dollars, like 22.50"
              autoComplete="off"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-32 font-mono tabular-nums"
            />
          </div>
        </div>
        <CopyText text={order.email} className="h-10 max-w-full min-w-0">
          Copy their email
        </CopyText>
      </div>
      {best && (
        <p className="text-sm break-words text-hc-muted">
          Cheapest we saw: {formatUSD(totalCents(best))} at {best.seller}
        </p>
      )}
      <Textarea
        name="note"
        maxLength={500}
        aria-label="Message for the maker"
        value={message}
        onChange={(e) => setEdited(e.target.value)}
        className="min-h-24!"
      />
      <div className="flex flex-wrap gap-2">
        <CopyText text={message} className="h-10">
          Copy message
        </CopyText>
        <a
          href="https://hcb.hackclub.com"
          target="_blank"
          rel="noopener noreferrer"
          data-buy
          onClick={() => setOpened(true)}
          className={buttonClass({ variant: opened ? "secondary" : "primary", className: "flex-1" })}
        >
          Open HCB
          <Icon name="external" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" variant={opened ? "primary" : "secondary"} disabled={busy} className="w-full">
        {busy ? "Saving…" : "I sent it"}
      </Button>
    </form>
  );
}
