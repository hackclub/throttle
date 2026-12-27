import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShopFloor } from "@/components/shop/ShopFloor";
import { ShopViewer, ShopViewerProvider } from "@/components/shop/viewer";
import { getCurrentUser } from "@/lib/auth/session";
import { SHOP } from "@/lib/shop";
import { FUEL_PER_HOUR } from "@/lib/tiers";

const title = "Duty Free · Throttle";
const description = "spend the fuel you get from building on parts, tools and drones";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", url: "/shop" },
};

// Open to everyone, so people can see what they'd be building towards. The
// whole shop is in the static shell; only the fuel waits for the session.
export default function ShopPage() {
  return (
    <div className="logbook space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h1 className="text-4xl tracking-tight">Duty Free</h1>
          <p className="mt-2 max-w-[56ch] text-hc-dark/80">
            spend the fuel you get from building here! set the things you want as goals and order
            them when you have enough
          </p>
          <Suspense fallback={null}>
            <OrdersLink />
          </Suspense>
        </div>
        <nav aria-label="Shop sections" className="flex flex-wrap gap-1.5">
          {SHOP.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="inline-flex h-8 items-center overflow-hidden rounded-md bg-hc-dark pr-2 text-sm text-white transition-colors hover:bg-hc-dark/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
            >
              <span
                aria-hidden
                className="mr-2 grid h-full w-6 place-items-center bg-hc-yellow font-mono font-semibold text-hc-dark"
              >
                {s.gate}
              </span>
              {s.name}
            </a>
          ))}
        </nav>
      </header>

      <ShopViewerProvider>
        <Suspense fallback={null}>
          <CurrentViewer />
        </Suspense>
        <ShopFloor />
      </ShopViewerProvider>

      <dl className="grid gap-x-10 gap-y-5 border-t border-line pt-6 sm:grid-cols-3">
        <Fact term="Earning fuel">
          you get {FUEL_PER_HOUR} fuel for every approved build hour, and for design hours your
          grant didnt use. it gets added once your Build Review is approved
        </Fact>
        <Fact term="Shipping">
          its included in the price. if we cant ship something to you, you get a grant to buy it
          locally
        </Fact>
        <Fact term="Prices">
          they arent final, they might change since they follow what stuff really costs. once you
          order, your price stays the same. product photos belong to the people who make them
        </Fact>
      </dl>
    </div>
  );
}

async function CurrentViewer() {
  const user = await getCurrentUser();
  return <ShopViewer fuel={user ? user.fuel : null} />;
}

async function OrdersLink() {
  if (!(await getCurrentUser())) return null;
  return (
    <Link
      href="/shop/orders"
      className="mt-2 inline-block rounded-sm font-bold text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
    >
      Your orders
    </Link>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-bold">{term}</dt>
      <dd className="mt-1 text-[15px] text-hc-dark/80">{children}</dd>
    </div>
  );
}
