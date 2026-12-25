"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/stats", label: "Stats" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/approved", label: "Approved" },
  { href: "/admin/grants", label: "Grants" },
  { href: "/admin/fulfilment", label: "Fulfilment" },
  { href: "/admin/projects", label: "Projects" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/activity", label: "Activity" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Same shape as the docs nav: a scroll row on mobile, a sticky column from md. */
export function StaffNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="overflow-x-auto md:sticky md:top-6 md:overflow-visible">
      <p className="hidden pb-3 text-xs text-hc-muted md:block md:pl-3">Admin</p>
      <ul className="flex gap-4 whitespace-nowrap md:flex-col md:gap-0.5">
        <li className="flex items-center text-xs text-hc-muted md:hidden">Admin</li>
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "block border-b-2 py-2.5 text-sm transition-colors md:border-b-0 md:border-l-2 md:py-1.5 md:pl-3",
                  active
                    ? "border-hc-red font-bold text-hc-dark"
                    : "border-transparent text-hc-muted hover:text-hc-dark",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
