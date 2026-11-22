"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/**
 * A header link that marks itself as the current page. `match` lists the path
 * prefixes that count as this section (defaults to `href`). Render it inside a
 * <Suspense> with a plain link as the fallback, since usePathname can suspend
 * on routes with dynamic params.
 */
export function NavLink({
  href,
  match,
  className,
  activeClassName,
  inactiveClassName,
  children,
}: {
  href: string;
  match?: string[];
  className?: string;
  activeClassName?: string;
  inactiveClassName?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const prefixes = match ?? [href];
  const active = prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(className, active ? activeClassName : inactiveClassName)}
    >
      {children}
    </Link>
  );
}
