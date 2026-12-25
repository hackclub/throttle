"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";
import type { AdminCounts } from "@/lib/admin-counts";

const GROUPS = [
  {
    label: "Admin",
    items: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/stats", label: "Stats" },
    ],
  },
  {
    label: "Reviewing",
    items: [
      { href: "/admin/reviews", label: "Reviews" },
      { href: "/admin/approved", label: "Approved" },
      { href: "/admin/reviewers", label: "Reviewers" },
    ],
  },
  {
    label: "Sending",
    items: [
      { href: "/admin/grants", label: "Grants" },
      { href: "/admin/fulfilment", label: "Fulfilment" },
    ],
  },
  {
    label: "Everything",
    items: [
      { href: "/admin/projects", label: "Projects" },
      { href: "/admin/users", label: "Users" },
      { href: "/admin/activity", label: "Activity" },
    ],
  },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A scroll row on mobile, a sticky column with headings from md. The numbers are what's waiting. */
export function StaffNav({ counts = {} }: { counts?: AdminCounts }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="overflow-x-auto md:sticky md:top-6 md:overflow-visible">
      <div className="flex gap-4 whitespace-nowrap md:flex-col md:gap-5">
        {GROUPS.map((group) => (
          <div key={group.label}>
            <p className="hidden pb-1.5 text-xs text-hc-muted md:block md:pl-3">{group.label}</p>
            <ul className="flex gap-4 md:flex-col md:gap-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                const waiting = counts[item.href] ?? 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "flex items-center justify-between gap-2 border-b-2 py-2.5 text-sm transition-colors md:border-b-0 md:border-l-2 md:py-1.5 md:pr-3 md:pl-3",
                        active
                          ? "border-hc-red font-bold text-hc-dark"
                          : "border-transparent text-hc-muted hover:text-hc-dark",
                      )}
                    >
                      {item.label}
                      {waiting > 0 && (
                        <span className="relative rounded-md bg-hc-red/15 px-1.5 font-mono text-xs leading-5 font-medium text-hc-dark tabular-nums">
                          {waiting}
                          <span className="sr-only"> waiting</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
