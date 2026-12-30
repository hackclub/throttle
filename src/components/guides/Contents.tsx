"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon";
import type { Heading } from "./GuideMarkdown";

/** The id of the last heading that has scrolled up to the top of the window. */
function useCurrentHeading(headings: Heading[]): string | undefined {
  const [current, setCurrent] = useState(headings[0]?.id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let id = headings[0]?.id;
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 100) id = h.id;
      }
      // The last section is too short to reach the top, so the end of the page counts for it.
      const root = document.documentElement;
      if (window.scrollY + window.innerHeight >= root.scrollHeight - 2) id = headings.at(-1)?.id ?? id;
      setCurrent(id);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [headings]);
  return current;
}

function List({
  headings,
  current,
  onPick,
}: {
  headings: Heading[];
  current?: string;
  onPick?: () => void;
}) {
  return (
    <ul className="space-y-0.5 text-sm leading-snug">
      {headings.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            onClick={onPick}
            aria-current={h.id === current ? "location" : undefined}
            className={cx(
              "block border-l-2 py-1.5 pr-2 [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hc-blue-dark",
              h.level === 1 ? "pl-2.5 font-bold" : "pl-6",
              h.id === current
                ? "border-hc-red bg-white text-hc-dark"
                : "border-transparent text-hc-dark/80 hover:border-line hover:text-hc-dark",
            )}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Table of contents: a sticky column on large screens, a button that opens a list on small ones. */
export function Contents({ headings }: { headings: Heading[] }) {
  const current = useCurrentHeading(headings);
  const column = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  // Keep the highlighted item in view by scrolling the column only, never the page.
  useEffect(() => {
    const box = column.current;
    const item = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !item) return;
    const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top < 40 || top + item.offsetHeight > box.clientHeight - 40) {
      box.scrollTop += top - box.clientHeight / 3;
    }
  }, [current]);

  const close = () => menu.current?.removeAttribute("open");

  return (
    <>
      <details
        ref={menu}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          close();
          menu.current?.querySelector("summary")?.focus();
        }}
        className="group sticky top-2 z-20 lg:hidden"
      >
        <summary className="flex h-10 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hc-blue-dark [&::-webkit-details-marker]:hidden">
          On this page
          <Icon name="chevron-right" className="group-open:rotate-90" />
        </summary>
        <nav
          aria-label="On this page"
          onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest" })}
          className="absolute inset-x-0 top-12 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-lg border border-line bg-mist p-2"
        >
          <List headings={headings} current={current} onPick={close} />
        </nav>
      </details>

      <nav
        ref={column}
        aria-label="On this page"
        className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] self-start overflow-y-auto overscroll-contain [scrollbar-color:var(--color-hc-muted)_transparent] [scrollbar-width:thin] lg:block"
      >
        <p className="mb-2 pl-3 text-sm font-bold">On this page</p>
        <List headings={headings} current={current} />
      </nav>
    </>
  );
}
