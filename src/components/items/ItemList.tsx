"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { EmptyPanel, FilterTabs, panel } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import type { AdminItem } from "@/lib/shop-items";
import { MAX_CENTS_PER_HOUR } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { ItemEditor } from "./ItemEditor";
import { ItemRow } from "./ItemRow";
import { hasNoLink, hourOf, isOver, itemsHref, median, parseSort, parseView, type View } from "./view";

/** Stands for the "add an item" form. No item's key has a plus in it. */
const NEW = "+";

const VIEWS: { key: View; label: string; shows: (item: AdminItem) => boolean }[] = [
  { key: "all", label: "All", shows: () => true },
  { key: "over", label: `Over $${MAX_CENTS_PER_HOUR / 100}/h`, shows: isOver },
  { key: "nolink", label: "No link", shows: hasNoLink },
  { key: "hidden", label: "Hidden", shows: (i) => i.hidden },
];

export function ItemList({ items }: { items: AdminItem[] }) {
  const search = useSearchParams();
  const view = parseView(search.get("view"));
  const param = search.get("item");
  const [q, setQ] = useState(() => search.get("q") ?? "");
  const [sort, setSort] = useState(() => parseSort(search.get("sort")));
  const [open, setOpen] = useState(param);
  const [seen, setSeen] = useState(param);
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState<{ next: string | null } | null>(null);
  const [said, setSaid] = useState("");
  const shown = useRef<string | null>(null);
  const focusOn = useRef<string | null>(null);

  function go(next: string | null) {
    if (next === null) focusOn.current = open;
    setAsk(null);
    setDirty(false);
    setOpen(next);
  }
  function request(next: string | null) {
    if (open && dirty) setAsk({ next });
    else go(next);
  }

  // A link from elsewhere on the site asks for an item.
  if (param !== seen) {
    setSeen(param);
    if (param && param !== open) {
      if (open && dirty) setAsk({ next: param });
      else setOpen(param);
    }
  }

  // The address follows the screen, so a reload or a copied link comes back here.
  const query = search.toString();
  useEffect(() => {
    if (window.location.pathname !== "/admin/items") return;
    const href = itemsHref({ view, q, sort, item: open === NEW ? null : open });
    if (href !== window.location.pathname + window.location.search) window.history.replaceState(null, "", href);
  }, [view, q, sort, open, query]);

  useEffect(() => {
    if (focusOn.current) {
      document.getElementById(`item-${focusOn.current}`)?.focus();
      focusOn.current = null;
    }
    if (open === shown.current) return;
    if (!open) {
      shown.current = null;
      return;
    }
    const button = document.getElementById(`item-${open}`);
    const row = button?.closest("li");
    if (!button || !row) return;
    shown.current = open;
    const { top } = row.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight / 2) row.scrollIntoView({ block: "start" });
    if (document.activeElement === document.body) button.focus({ preventScroll: true });
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Esc in the search box or a list already means something.
      const el = e.target as HTMLElement;
      if (e.key !== "Escape" || e.defaultPrevented || el.matches('input[type="search"], select')) return;
      if (ask) setAsk(null);
      else if (dirty) setAsk({ next: null });
      else {
        focusOn.current = open;
        setOpen(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dirty, ask]);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(timer);
  }, [said]);

  const onDirty = useCallback((value: boolean) => setDirty(value), []);

  function saved(from: string, key: string) {
    const added = from === NEW;
    setSaid(added ? "Added" : "Saved");
    setDirty(false);
    setAsk(null);
    if (added) setOpen(key);
    else {
      focusOn.current = from;
      setOpen((now) => (now === from ? null : now));
    }
  }

  const needle = q.trim().toLowerCase();
  const current = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const matches = items.filter(
    (i) => current.shows(i) && (!needle || `${i.title}\n${i.vendor}`.toLowerCase().includes(needle)),
  );
  // The one being edited stays put, even if it no longer matches.
  const rows = items.filter((i) => i.key === open || matches.includes(i));
  if (sort === "hour") rows.sort((a, b) => (hourOf(b) ?? -1) - (hourOf(a) ?? -1));
  if (sort === "fuel") rows.sort((a, b) => a.now.fuel - b.now.fuel);

  const editor = (item: AdminItem | null) => (
    <ItemEditor
      key={item?.key ?? NEW}
      item={item}
      asking={ask !== null}
      onDirty={onDirty}
      onDiscard={() => go(ask?.next ?? null)}
      onKeep={() => setAsk(null)}
      onCancel={() => request(null)}
      onSaved={(key) => saved(item?.key ?? NEW, key)}
    />
  );

  return (
    <div className="space-y-4">
      <Facts items={items} />
      <FilterTabs
        label="Which items"
        items={VIEWS.map((v) => ({
          href: itemsHref({ view: v.key, q, sort, item: open === NEW ? null : open }),
          label: v.label,
          current: v.key === view,
        }))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-64">
          <Input
            type="search"
            aria-label="Search by name or vendor"
            placeholder="Search name or vendor"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="!py-1.5"
          />
        </div>
        <div className="w-48">
          <Select aria-label="Sort" value={sort} onChange={(e) => setSort(parseSort(e.target.value))} className="!py-1.5">
            <option value="shop">Shop order</option>
            <option value="hour">$/h, high to low</option>
            <option value="fuel">Fuel, low to high</option>
          </Select>
        </div>
        <Button
          id={`item-${NEW}`}
          size="sm"
          className="ml-auto"
          aria-expanded={open === NEW}
          onClick={() => request(open === NEW ? null : NEW)}
        >
          <Icon name="plus" />
          Add item
        </Button>
      </div>

      {open === NEW && (
        <ul>
          <li className={cx(panel, "scroll-mt-3")}>{editor(null)}</li>
        </ul>
      )}

      {rows.length === 0 ? (
        <EmptyPanel>
          {needle ? "Nothing matches that search here." : "Nothing here."}{" "}
          <Link href="/admin/items" scroll={false} onClick={() => setQ("")} className="text-hc-blue-dark underline">
            Show all items
          </Link>
        </EmptyPanel>
      ) : (
        // One flat list, so sorting moves rows without losing what's typed in the open one.
        <ul className={cx(panel, "divide-y divide-line")}>
          {rows.map((item, at) => (
            <Fragment key={item.key}>
              {sort === "shop" && item.sectionId !== rows[at - 1]?.sectionId && (
                <li key="heading" className="px-3 pt-4 pb-1.5">
                  <h2 className="text-sm font-bold">{item.sectionName}</h2>
                </li>
              )}
              <ItemRow key="row" item={item} open={item.key === open} onToggle={() => request(item.key === open ? null : item.key)}>
                {item.key === open && editor(item)}
              </ItemRow>
            </Fragment>
          ))}
        </ul>
      )}

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center p-3">
        {said && (
          <p className="flex items-center gap-2 rounded-lg border border-line bg-mist px-4 py-2 text-sm shadow-lg">
            <Icon name="check" className="text-hc-green" />
            {said}
          </p>
        )}
      </div>
    </div>
  );
}

function Facts({ items }: { items: AdminItem[] }) {
  const live = items.filter((i) => !i.hidden);
  const over = items.filter(isOver).length;
  const noLink = items.filter(hasNoLink).length;
  const middle = median(live.filter((i) => i.kind === "buy").flatMap((i) => hourOf(i) ?? []));
  return (
    <p className="-mt-2 text-sm text-hc-muted tabular-nums">
      {live.length} in the shop · {items.length - live.length} hidden ·{" "}
      <span className={cx(over > 0 && "font-bold text-cherry")}>
        {over} over {formatUSD(MAX_CENTS_PER_HOUR)}/h
      </span>{" "}
      · {noLink} to buy with no vendor link
      {middle !== null && ` · middle ${formatUSD(middle)}/h on things we buy`}
    </p>
  );
}
