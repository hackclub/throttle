import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopFloor } from "@/components/shop/ShopFloor";
import { getCurrentUser } from "@/lib/auth/session";
import { SHOP } from "@/lib/shop";
import { FUEL_PER_HOUR } from "@/lib/tiers";

const title = "Duty Free · Throttle";
const description = "Turn the hours you spend building into parts, tools and aircraft.";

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
            Spend the fuel you earn from building. Ordering opens once the first flights are
            approved, so for now, look around and pick a goal.
          </p>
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

      <Suspense fallback={<ShopFloor viewer={{ state: "loading" }} />}>
        <ShopFloorForViewer />
      </Suspense>

      <dl className="grid gap-x-10 gap-y-5 border-t border-line pt-6 sm:grid-cols-3">
        <Fact term="Earning fuel">
          {FUEL_PER_HOUR} fuel for every approved build hour, and for design hours your grant
          didn&apos;t use. You get it when your Build Review is approved.
        </Fact>
        <Fact term="Shipping">
          Included in the price. If we can&apos;t ship something to you, you get a grant to buy it
          locally.
        </Fact>
        <Fact term="Prices">
          They follow what things really cost, so they can change until ordering opens. Photos
          belong to the products&apos; makers.
        </Fact>
      </dl>
    </div>
  );
}

async function ShopFloorForViewer() {
  const user = await getCurrentUser();
  return <ShopFloor viewer={user ? { state: "in", fuel: user.fuel } : { state: "out" }} />;
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-bold">{term}</dt>
      <dd className="mt-1 text-[15px] text-hc-dark/80">{children}</dd>
    </div>
  );
}
