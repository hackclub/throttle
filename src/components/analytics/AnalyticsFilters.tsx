"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { hrefWith } from "@/components/admin/AdminUI";
import { cx } from "@/components/ui/cx";
import type { Filters } from "@/lib/analytics/filters";
import { STATUS_LABEL } from "@/lib/status";

const field =
  "h-9 rounded-lg border border-line bg-white px-3 text-sm text-hc-dark focus:border-hc-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40";

/** Filters for everything below it. Picking one applies it, and / jumps to the search. */
export function AnalyticsFilters({
  filters,
  keep,
  suggestions,
  summary,
  filtered,
}: {
  filters: Filters;
  /** The page's own parameters, like a chart's range. */
  keep: Record<string, string>;
  /** Project titles and makers, offered while typing. */
  suggestions: string[];
  summary: string;
  filtered: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      // Next.js keeps the page before this one around, hidden.
      if (!search.current?.checkVisibility()) return;
      e.preventDefault();
      search.current.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function apply(event?: FormEvent) {
    event?.preventDefault();
    if (!form.current) return;
    const data = new FormData(form.current);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const href = hrefWith(pathname, {
      tier: value("tier"),
      status: value("status"),
      days: value("days"),
      q: value("q"),
      guard: data.has("guard") ? undefined : "off",
      ...keep,
    });
    startTransition(() => router.replace(href, { scroll: false }));
  }

  return (
    <form
      ref={form}
      onSubmit={apply}
      role="search"
      aria-label="Filter analytics"
      className={cx("flex flex-wrap items-center gap-x-3 gap-y-3 text-sm transition-opacity", pending && "opacity-60")}
    >
      <select name="days" aria-label="Started" defaultValue={filters.days ?? ""} onChange={() => apply()} className={field}>
        <option value="">Started any time</option>
        <option value="7">Started in 7 days</option>
        <option value="30">Started in 30 days</option>
        <option value="90">Started in 90 days</option>
      </select>
      <select name="tier" aria-label="Tier" defaultValue={filters.tier ?? ""} onChange={() => apply()} className={field}>
        <option value="">All tiers</option>
        {[1, 2, 3].map((tier) => (
          <option key={tier} value={tier}>
            Tier {tier}
          </option>
        ))}
      </select>
      <select name="status" aria-label="Stage" defaultValue={filters.status ?? ""} onChange={() => apply()} className={field}>
        <option value="">All stages</option>
        {Object.entries(STATUS_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <input
        ref={search}
        type="search"
        name="q"
        defaultValue={filters.q}
        placeholder="Project, maker or #id"
        aria-label="Search projects and makers"
        aria-keyshortcuts="/"
        list="analytics-suggestions"
        className={cx(field, "w-full min-w-0 placeholder:text-hc-muted sm:w-64")}
      />
      <datalist id="analytics-suggestions">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <label
        className="flex cursor-pointer items-center gap-2"
        title="More than 100 h in one journal entry, or 1,000 h from Hackatime on one project"
      >
        <input type="checkbox" name="guard" defaultChecked={filters.guard} onChange={() => apply()} className="size-4 accent-hc-blue" />
        Leave out impossible hours
      </label>
      <p role="status" className="text-hc-muted tabular-nums sm:ml-auto">
        {summary}
      </p>
      {filtered && (
        <button
          type="button"
          onClick={() => startTransition(() => router.replace(hrefWith(pathname, keep), { scroll: false }))}
          className="text-hc-blue-dark hover:underline"
        >
          Reset
        </button>
      )}
    </form>
  );
}
