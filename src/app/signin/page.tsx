import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { getCurrentUser } from "@/lib/auth/session";
import { detailsEnabled } from "@/lib/hca-details";

export const metadata: Metadata = { title: "Sign in · Throttle" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The panel prerenders into the shell. The session check and the ?error read
// are request-time, so each sits behind its own <Suspense>.
export default function SignInPage({ searchParams }: Props) {
  return (
    <main className="blueprint relative flex min-h-svh flex-col items-center justify-center overflow-x-hidden px-4 pb-16 pt-28 sm:pt-36">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      {/* Official Hack Club flag banner (hackclub.com/brand) */}
      <a href="https://hackclub.com/" className="absolute left-2.5 top-0 z-20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://assets.hackclub.com/flag-orpheus-top.svg" alt="Hack Club" className="w-36 sm:w-56" />
      </a>

      <div className="w-full max-w-sm">
        <p className="text-center text-4xl font-bold tracking-tight text-hc-dark">Throttle</p>

        <div className="mt-4 rounded-lg border border-line bg-white p-6">
          <h1 className="text-xl font-bold text-hc-dark">Sign in to Throttle</h1>
          <p className="mt-1 text-sm text-hc-muted">Your aircraft, flight log and reviewer notes all live in here.</p>

          <Suspense fallback={null}>
            <HackClubError searchParams={searchParams} />
          </Suspense>

          <Suspense fallback={null}>
            <DetailsNote />
          </Suspense>

          {/* Plain <a>: a route handler, so it must not be prefetched like a page. */}
          <a href="/api/auth/hackclub" className={buttonClass({ className: "mt-5 w-full" })}>
            Continue with Hack Club
          </a>

          <div className="my-5 flex items-center gap-3 text-xs text-hc-muted" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>

          {/* A plain GET form to the same route handler. Hack Club Auth emails the code. */}
          <form action="/api/auth/hackclub" method="get" className="space-y-3">
            <label htmlFor="email" className="sr-only">
              Email address
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
            <button type="submit" className={buttonClass({ variant: "secondary", className: "w-full" })}>
              Email me a login code
            </button>
          </form>
          <p className="mt-3 text-xs text-hc-muted">
            Hack Club Auth sends the code and checks it. No account yet? It makes one for you.
          </p>
        </div>
      </div>
    </main>
  );
}

/** Read at request time, so the switch works without a rebuild. */
async function DetailsNote() {
  await connection();
  if (!detailsEnabled()) return null;
  return (
    <p className="mt-3 text-sm text-hc-dark/80">
      We ask Hack Club for your birthday and address, because every approved project needs them.
      Reviewers and other makers can&apos;t see them.
    </p>
  );
}

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect("/hangar");
  return null;
}

const ERRORS: Record<string, string | undefined> = {
  provider_access_denied: "Sign-in was cancelled. Try again when you're ready.",
  banned: "This account can't use Throttle. If you think that's a mistake, ask in #throttle-help on the Hack Club Slack.",
};

async function HackClubError({ searchParams }: Pick<Props, "searchParams">) {
  const { error, reason } = await searchParams;
  if (error !== "hackclub") return null;
  // Only short slugs from our own callback; anything else is ignored.
  const code = typeof reason === "string" && /^[a-z_]{1,48}$/.test(reason) ? reason : null;
  return (
    <div className="mt-4" role="alert">
      <p className="text-sm text-cherry">
        {(code && ERRORS[code]) || "Hack Club sign-in didn't work. Try again."}
      </p>
      {code && !ERRORS[code] && (
        <p className="mt-1 font-mono text-xs text-hc-muted">reason: {code}</p>
      )}
    </div>
  );
}
