"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { addItem, saveItem } from "@/app/(workspace)/admin/items/actions";
import { MAX_ITEM_CHARS, type ItemField, type ItemState } from "@/app/(workspace)/admin/items/form-state";
import { FormError } from "@/components/admin/FormError";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea, describedBy } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { SHOP, findShopItem, type ShopPicture } from "@/lib/shop";
import type { AdminItem } from "@/lib/shop-items";
import { centsPerHour } from "@/lib/sourcing/types";
import { checkFile, uploadFile } from "@/lib/upload-client";
import { COVER_ERROR, COVER_TYPES } from "@/lib/upload-rules";
import { formatUSD } from "@/lib/tiers";
import { PerHour } from "./PerHour";
import { Tile } from "./Tile";
import { parseCents, parseFuel, safeLink, suggestedFuel } from "./view";

const never = () => () => {};

const money = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));

function draftOf(item: AdminItem | null) {
  return {
    section: "",
    fuel: item ? String(item.now.fuel) : "",
    cost: money(item?.costCents ?? null),
    shipping: money(item?.shippingCents ?? null),
    vendor: item?.vendor ?? "",
    vendorUrl: item?.vendorUrl ?? "",
    staffNote: item?.staffNote ?? "",
    name: item?.now.name ?? "",
    blurb: item?.now.blurb ?? "",
    note: item?.now.note ?? "",
    ask: item?.now.ask ?? "",
    /** "" keeps what's there, "reset" goes back to the original. */
    photo: "",
    digital: false,
    // A new item starts hidden, so it can be looked at before it goes live.
    hidden: item ? item.hidden : true,
  };
}

type Draft = ReturnType<typeof draftOf>;

type Props = {
  /** Null to add a new item. */
  item: AdminItem | null;
  /** We were asked to close with unsaved changes. */
  asking: boolean;
  onDirty: (dirty: boolean) => void;
  onDiscard: () => void;
  onKeep: () => void;
  onCancel: () => void;
  onSaved: (key: string) => void;
};

export function ItemEditor({ item, asking, onDirty, onDiscard, onKeep, onCancel, onSaved }: Props) {
  // As it was when opened: saving sends this version, so a change made since then is caught.
  const [start] = useState(item);
  const [initial] = useState(() => draftOf(item));
  const [draft, setDraft] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  const [state, formAction, pending] = useActionState(async (prev: ItemState, data: FormData) => {
    const next = await (start ? saveItem : addItem)(prev, data);
    if (next.saved) onSaved(next.saved);
    return next;
  }, {});
  // A link can open the editor before scripts run, when Save would only reload the page.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const form = useRef<HTMLFormElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const keep = useRef<HTMLButtonElement>(null);

  const dirty = uploading || (Object.keys(initial) as (keyof Draft)[]).some((k) => draft[k] !== initial[k]);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (asking) {
      keep.current?.focus();
      keep.current?.scrollIntoView({ block: "nearest" });
    }
  }, [asking]);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const errors: Partial<Record<ItemField, string>> = { ...state.fieldErrors };
  if (uploadError) errors.photo = uploadError;

  const original = start?.original ?? null;
  const originalPicture = start && original ? (findShopItem(SHOP, start.key)?.picture ?? null) : null;
  const picture: ShopPicture | null =
    draft.photo === "reset"
      ? originalPicture
      : draft.photo
        ? { kind: "photo", src: draft.photo, unoptimized: true }
        : (start?.now.picture ?? null);

  const isGrant = start?.kind === "grant";
  const id = (name: string) => `${start?.key ?? "new"}-${name}`;

  function submit(e: FormEvent) {
    // By hand instead of <form action>, which would reset the fields after an error.
    e.preventDefault();
    if (pending || uploading) return;
    const data = new FormData();
    for (const [key, value] of Object.entries(draft)) {
      if (typeof value === "string") data.set(key, value);
      else if (value) data.set(key, "on");
    }
    if (start) {
      data.set("key", start.key);
      data.set("version", String(start.version));
    }
    startTransition(() => formAction(data));
  }

  async function pickPhoto(picked: File | undefined) {
    if (!picked) return;
    if (file.current) file.current.value = "";
    const problem = COVER_TYPES.includes(picked.type) ? checkFile(picked, "photo") : COVER_ERROR;
    setUploadError(problem ?? undefined);
    if (problem) return;
    setUploading(true);
    try {
      set("photo", await uploadFile(picked, "photo"));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "The photo didn't upload. Try again.");
    } finally {
      setUploading(false);
    }
  }

  /** The label, input and error of one field, and what it said before we changed it. */
  function text(
    name: "fuel" | "cost" | "shipping" | "vendor" | "vendorUrl" | "name" | "blurb" | "note" | "ask" | "staffNote",
    label: string,
    {
      hint,
      multiline,
      mode,
      max,
      after,
    }: { hint?: string; multiline?: boolean; mode?: "numeric" | "decimal" | "url"; max?: number; after?: ReactNode } = {},
  ) {
    const error = errors[name];
    const was = original && name in original ? String(original[name as keyof typeof original]) : null;
    const changed = was !== null && draft[name].trim() !== was;
    const props = {
      id: id(name),
      value: draft[name],
      invalid: Boolean(error),
      maxLength: max,
      "aria-describedby": describedBy(id(name), { hint, error }),
    };
    return (
      <Field label={label} htmlFor={id(name)} hint={hint} error={error} className="min-w-0">
        {multiline ? (
          <Textarea {...props} className="!min-h-16" onChange={(e) => set(name, e.target.value)} />
        ) : (
          <Input
            {...props}
            type="text"
            inputMode={mode}
            autoComplete="off"
            className={mode === "numeric" || mode === "decimal" ? "font-mono tabular-nums" : undefined}
            onChange={(e) => set(name, e.target.value)}
          />
        )}
        {changed && (
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-hc-muted">
            <span className="min-w-0 break-words">{was ? `Was ${name === "fuel" ? `${Number(was).toLocaleString("en-US")} fuel` : `“${was}”`}` : "Was empty"}</span>
            <button
              type="button"
              onClick={() => set(name, was)}
              className="rounded-sm py-0.5 font-medium text-hc-blue-dark hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
            >
              Use original<span className="sr-only"> {label.toLowerCase()}</span>
            </button>
          </p>
        )}
        {after}
      </Field>
    );
  }

  const fuel = parseFuel(draft.fuel);
  const cost = isGrant ? (start?.costCents ?? null) : parseCents(draft.cost);
  const shipping = isGrant ? 0 : parseCents(draft.shipping);
  const total = cost === null || (draft.shipping.trim() && shipping === null) ? null : cost + (shipping ?? 0);
  const suggestion = total ? suggestedFuel(total) : null;
  const link = safeLink(draft.vendorUrl);

  return (
    <form ref={form} onSubmit={submit} noValidate aria-label={start ? `Edit ${start.title}` : "Add item"} className="space-y-6 p-3 sm:p-4">
      {!start && (
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <Field label="Section" htmlFor={id("section")} error={errors.section}>
            <Select
              id={id("section")}
              value={draft.section}
              invalid={Boolean(errors.section)}
              aria-describedby={describedBy(id("section"), { error: errors.section })}
              onChange={(e) => set("section", e.target.value)}
              autoFocus
            >
              <option value="">Pick one</option>
              {SHOP.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Check label="Nothing to ship" checked={draft.digital} onChange={(v) => set("digital", v)} />
        </div>
      )}

      <div className="space-y-3">
        <div className="grid items-start gap-4 sm:grid-cols-3">
          {text("fuel", "Fuel price", { mode: "numeric" })}
          {!isGrant && text("cost", "Item cost ($)", { mode: "decimal" })}
          {!isGrant && text("shipping", "Shipping ($)", { mode: "decimal" })}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="w-52 max-w-full">
            {fuel !== null && total !== null ? (
              <PerHour totalCents={total} fuel={fuel} beforeShipping={!isGrant && !draft.shipping.trim()} />
            ) : (
              <p className="text-sm text-hc-muted">Fill in fuel and item cost to see $/h.</p>
            )}
          </div>
          {isGrant && cost !== null && <p className="text-sm text-hc-muted">A grant costs its face value, {formatUSD(cost)}.</p>}
          {suggestion !== null && total !== null && suggestion !== fuel && suggestion <= 1_000_000_000 && (
            <Button variant="secondary" size="sm" className="max-w-full !whitespace-normal" onClick={() => set("fuel", String(suggestion))}>
              Use {suggestion.toLocaleString("en-US")} fuel ({formatUSD(centsPerHour(total, suggestion))}/h)
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        {!isGrant && text("vendor", "Vendor", { max: MAX_ITEM_CHARS.vendor })}
        {!isGrant &&
          text("vendorUrl", "Vendor link", {
            mode: "url",
            after: link && (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-sm text-sm text-hc-blue-dark hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
              >
                Open link
                <Icon name="external" size={14} />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ),
          })}
        <div className="sm:col-span-2">
          {text("staffNote", "Staff note", { hint: "Only admins see this.", multiline: true, max: MAX_ITEM_CHARS.staffNote })}
        </div>
      </div>

      <fieldset className="min-w-0 space-y-4 border-t border-line pt-4">
        <legend className="float-left w-full text-sm font-bold">What makers see</legend>
        <div className="clear-both grid items-start gap-4 sm:grid-cols-2">
          {text("name", "Name", { max: MAX_ITEM_CHARS.name })}
          {text("blurb", "Description", { max: MAX_ITEM_CHARS.blurb })}
          {text("note", "Small note", { max: MAX_ITEM_CHARS.note })}
          {!start?.isVersion && text("ask", "Question when ordering", { max: MAX_ITEM_CHARS.ask })}
        </div>

        <div className="flex items-start gap-3">
          <Tile picture={picture} sizes="96px" className="size-24" />
          <Field label="Photo" htmlFor={id("photo")} error={errors.photo} className="min-w-0 flex-1">
            <input
              ref={file}
              id={id("photo")}
              type="file"
              accept={COVER_TYPES.join(",")}
              disabled={uploading}
              onChange={(e) => pickPhoto(e.target.files?.[0])}
              aria-invalid={errors.photo ? true : undefined}
              aria-describedby={describedBy(id("photo"), { error: errors.photo })}
              className="block w-full min-w-0 rounded-lg text-sm text-hc-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-hc-dark hover:file:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
            />
            {uploading && <p role="status" className="text-sm text-hc-muted">Uploading…</p>}
            {original && draft.photo !== "reset" && (start?.hasOwnPhoto || draft.photo) && (
              <Button variant="secondary" size="sm" onClick={() => set("photo", start?.hasOwnPhoto ? "reset" : "")}>
                Use the original photo
              </Button>
            )}
          </Field>
        </div>

        <Check
          label="Hide from the shop"
          hint="Nobody can order it. Orders already placed stay."
          checked={draft.hidden}
          onChange={(v) => set("hidden", v)}
        />
      </fieldset>

      <div className="space-y-2">
        <FormError>{state.error}</FormError>
        {state.fieldErrors && <p role="alert" className="text-sm text-cherry">Not saved. Check the marked fields.</p>}
        {asking ? (
          <div role="alertdialog" aria-label="Discard changes?" className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold">Discard changes?</p>
            <Button size="sm" onClick={onDiscard}>
              Discard
            </Button>
            <button
              ref={keep}
              type="button"
              onClick={onKeep}
              className="h-8 rounded-lg border border-line bg-white px-3 text-sm font-medium hover:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
            >
              Keep editing
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!ready || pending || uploading}>
              {pending ? "Saving…" : start ? "Save" : "Add item"}
            </Button>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            {start?.updatedBy && <p className="ml-auto text-xs text-hc-muted">Last changed by {start.updatedBy}</p>}
          </div>
        )}
      </div>
    </form>
  );
}

function Check({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 py-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-hc-red focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
      />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-hc-muted">{hint}</span>}
      </span>
    </label>
  );
}
