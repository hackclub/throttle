import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { WorkspacePresence } from "@/components/WorkspacePresence";
import type { User } from "@/lib/db/schema";
import { NavLink } from "@/components/NavLink";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { getCurrentUser } from "@/lib/auth/session";
import { displayNameOf } from "@/lib/names";
import { profileHref } from "@/lib/profiles";

const navBase =
  "rounded-md px-1.5 py-1 text-sm transition-colors sm:px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40";
const navIdle = "text-hc-dark/70 hover:text-hc-dark";
const navLink = `${navBase} ${navIdle}`;
const navActive = "font-bold text-hc-dark";

// The frame is static and prerenders into the shell; only the parts that read
// the session cookie stream in behind <Suspense>. Docs are public, so the
// fallbacks match what a signed-out visitor sees. A page with data-wide in it
// (admin) is dark and uses the whole screen instead of the centered column (globals.css).
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="blueprint min-h-screen text-hc-dark">
      <header className="border-b border-line bg-white">
        {/* Wraps onto two rows on narrow phones instead of scrolling sideways. */}
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
          <Suspense fallback={<NavLinks />}>
            <MainNav />
          </Suspense>
          <Suspense fallback={<div className="h-8 w-28" aria-hidden />}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

async function MainNav() {
  const user = await getCurrentUser();
  return <NavLinks role={user?.role} />;
}

/** A section link that turns red on its own pages. Falls back to a plain link while the path resolves. */
function SectionLink({ href, match, children }: { href: string; match?: string[]; children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <Link href={href} className={navLink}>
          {children}
        </Link>
      }
    >
      <NavLink
        href={href}
        match={match}
        className={navBase}
        activeClassName={navActive}
        inactiveClassName={navIdle}
      >
        {children}
      </NavLink>
    </Suspense>
  );
}

function NavLinks({ role }: { role?: User["role"] }) {
  const staff = role === "admin" || role === "reviewer";
  return (
    <nav className="flex min-w-0 items-center gap-0.5 sm:gap-3">
      <Link
        href={role ? "/hangar" : "/"}
        // Staff have one more link, which only fits on a phone without the name. Hangar goes to the same place.
        className={cx("mr-2 shrink-0 font-bold tracking-tight", staff && "max-sm:hidden")}
      >
        Throttle
      </Link>
      {role && (
        <SectionLink href="/hangar" match={["/hangar", "/projects", "/submit"]}>
          Hangar
        </SectionLink>
      )}
      <SectionLink href="/explore">Explore</SectionLink>
      <SectionLink href="/docs">Docs</SectionLink>
      <SectionLink href="/guides">Guides</SectionLink>
      <SectionLink href="/shop">Shop</SectionLink>
      {staff && (
        <SectionLink href={role === "admin" ? "/admin" : "/admin/reviews"}>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-1.5 rounded-full bg-hc-red" />
            {role === "admin" ? "Admin" : "Review"}
          </span>
        </SectionLink>
      )}
    </nav>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Button href="/signin" variant="secondary" size="sm">
        Sign in
      </Button>
    );
  }
  const name = displayNameOf(user);
  return (
    <div className="flex shrink-0 items-center gap-3">
      {user.hcaId && <WorkspacePresence />}
      <Link
        href={profileHref(user.number)}
        aria-label={`${name}, your profile`}
        className="flex items-center gap-2 rounded-md text-sm text-hc-dark/80 transition-colors hover:text-hc-dark focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
      >
        <Avatar name={name} url={user.avatarUrl} className="size-8 text-sm" />
        <span className="hidden max-w-40 truncate md:inline">{name}</span>
      </Link>
      <Link
        href="/shop"
        title="Your fuel. Spend it in the shop"
        className="inline-flex h-8 items-center rounded-md bg-mist px-2.5 text-sm text-hc-dark transition-colors hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
      >
        <Fuel amount={user.fuel} />
      </Link>
      <form action="/api/auth/signout" method="post">
        <Button type="submit" variant="secondary" size="sm">
          Sign out
        </Button>
      </form>
    </div>
  );
}
