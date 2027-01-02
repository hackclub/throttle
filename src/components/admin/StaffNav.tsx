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
      { href: "/admin/analytics", label: "Analytics" },
    ],
  },
  {
    label: "Reviewing",
    items: [
      { href: "/admin/reviews", label: "Reviews" },
      { href: "/admin/approved", label: "Approved" },
      { href: "/admin/history", label: "Past reviews" },
      { href: "/admin/reviewers", label: "Reviewers" },
    ],
  },
  {
    label: "Sending",
    items: [
      { href: "/admin/grants", label: "Grants" },
      { href: "/admin/fulfilment", label: "Fulfilment" },
      { href: "/admin/items", label: "Shop items" },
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
    <nav aria-label="Admin" className="overflow-x-auto md:sticky md:top-0 md:max-h-dvh md:overflow-y-auto md:py-6">
      <div className="flex gap-4 whitespace-nowrap md:flex-col md:gap-6">
        {GROUPS.map((group) => (
          <div key={group.label}>
            <p className="hidden pb-1.5 text-xs font-medium text-hc-muted md:block md:pl-3">{group.label}</p>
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
                        "flex items-center justify-between gap-2 border-b-2 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40 md:rounded-md md:border-b-0 md:px-3 md:py-2 md:text-base",
                        active
                          ? "border-hc-red font-bold text-hc-dark md:bg-hc-red md:text-on-color"
                          : "border-transparent text-hc-dark/80 hover:text-hc-dark md:hover:bg-mist",
                      )}
                    >
                      {item.label}
                      {waiting > 0 && (
                        <span
                          className={cx(
                            "relative rounded-md bg-hc-red/15 px-1.5 font-mono text-xs leading-5 font-medium text-hc-dark tabular-nums",
                            active && "md:bg-white",
                          )}
                        >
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
