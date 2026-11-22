import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BiplaneMark } from "@/components/Biplane";
import { NavLink } from "@/components/NavLink";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { getCurrentUser, isReviewer } from "@/lib/auth/session";
import { displayNameOf } from "@/lib/names";

const navBase =
  "rounded-md px-2 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40";
const navIdle = "text-hc-dark/70 hover:text-hc-dark";
const navLink = `${navBase} ${navIdle}`;
const navActive = "text-cherry";

// The frame is static and prerenders into the shell; only the parts that read
// the session cookie stream in behind <Suspense>. Docs are public, so the
// fallbacks match what a signed-out visitor sees.
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="blueprint min-h-screen text-hc-dark">
      <header className="border-b border-line bg-white">
        {/* Wraps onto two rows on narrow phones instead of scrolling sideways. */}
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
          <Suspense fallback={<NavLinks signedIn={false} reviewer={false} />}>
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
  return <NavLinks signedIn={user !== null} reviewer={user !== null && isReviewer(user)} />;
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

function NavLinks({ signedIn, reviewer }: { signedIn: boolean; reviewer: boolean }) {
  return (
    <nav className="flex min-w-0 items-center gap-2 sm:gap-4">
      <Link
        href={signedIn ? "/hangar" : "/"}
        className="mr-2 inline-flex shrink-0 items-center gap-2 font-bold tracking-tight"
      >
        <BiplaneMark className="h-6" />
        <span className="hidden min-[400px]:inline">Throttle</span>
      </Link>
      {signedIn && (
        <SectionLink href="/hangar" match={["/hangar", "/projects", "/submit"]}>
          Hangar
        </SectionLink>
      )}
      <SectionLink href="/docs">Docs</SectionLink>
      {reviewer && (
        <SectionLink href="/admin">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-1.5 rounded-full bg-hc-red" />
            Staff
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
  return (
    <div className="flex shrink-0 items-center gap-3">
      <span className="hidden max-w-40 truncate text-sm text-hc-dark/80 md:inline">
        {displayNameOf(user)}
      </span>
      <Link
        href="/hangar"
        title="Your fuel"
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
