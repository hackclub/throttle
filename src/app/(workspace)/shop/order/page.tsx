import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Pass } from "@/components/shop/GoalPass";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { OrderForm } from "@/components/shop/OrderForm";
import { IdvHint } from "@/components/submit/IdvChecklist";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { hackClubAddressEnabled, importedAddress } from "@/lib/address";
import { isIdvVerified, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import type { User } from "@/lib/db/schema";
import { lastAddress } from "@/lib/orders";
import { findShopItem, goalKey, type ShopItem } from "@/lib/shop";
import { FUEL_PER_HOUR, formatHours } from "@/lib/tiers";

export const metadata: Metadata = { title: "Order · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ADDRESS_NOTICE: Record<string, string> = {
  filled: "Filled in from Hack Club. Check that it's right.",
  none: "You haven't saved an address on Hack Club yet, so type it in here.",
  failed: "We couldn't get your address from Hack Club, so type it in here.",
};

export default function OrderPage({ searchParams }: Props) {
  return (
    <div className="logbook mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl tracking-tight">Your order</h1>
      <Suspense fallback={<OrderSkeleton />}>
        <Order searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="h-40 rounded-lg border border-line bg-white" />
      <div className="h-96 rounded-lg border border-line bg-white" />
    </div>
  );
}

async function Order({ searchParams }: Props) {
  const user = await requireUser();
  const params = await searchParams;
  const item = typeof params.item === "string" ? findShopItem(params.item) : undefined;
  if (!item) redirect("/shop");

  const left = user.fuel - item.fuel;
  return (
    <>
      <Pass
        label="What you're ordering"
        picture={<ItemPicture picture={item.picture} sizes="128px" />}
        stub={
          <>
            <p className="text-sm text-hc-muted">Price</p>
            {/* Millions only fit the stub a size smaller. */}
            <Fuel
              amount={item.fuel}
              className={cx(
                "-ml-1.5 mt-1 block font-semibold",
                item.fuel < 1_000_000 ? "text-3xl" : "text-2xl",
              )}
            />
            <p className="mt-1 text-sm text-hc-muted">
              {left >= 0 ? (
                <>Leaves you {left.toLocaleString("en-US")} fuel</>
              ) : (
                <>You have {user.fuel.toLocaleString("en-US")} fuel</>
              )}
            </p>
          </>
        }
      >
        <h2 className="font-mono text-xl font-semibold">{item.name}</h2>
        <p className="mt-1 text-hc-dark/80">{item.blurb}</p>
        {item.note && <p className="mt-1 text-sm text-hc-muted">{item.note}</p>}
        {item.digital && (
          <p className="mt-2 text-sm text-hc-dark/80">
            {item.grant
              ? `We'll send it to ${user.email}, so we don't need your address.`
              : "We'll send it on Slack or by email, so we don't need your address."}
          </p>
        )}
      </Pass>
      {left < 0 ? <NotEnough short={-left} /> : <Checkout user={user} item={item} result={params.address} />}
    </>
  );
}

function NotEnough({ short }: { short: number }) {
  return (
    <div className="rounded-lg border border-line bg-white px-5 py-6 sm:px-6">
      <p>
        You need {short.toLocaleString("en-US")} more fuel for this. That&apos;s about{" "}
        {formatHours(short / FUEL_PER_HOUR)} of building.
      </p>
      <Button href="/shop" variant="secondary" className="mt-4">
        Back to the shop
      </Button>
    </div>
  );
}

async function Checkout({ user, item, result }: { user: User; item: ShopItem; result: unknown }) {
  const idv = await refreshIdv(user);
  if (!isIdvVerified(idv.status)) {
    return (
      <div className="rounded-lg border border-line bg-white px-5 py-6 sm:px-6">
        <p className="font-bold">We need to verify your ID before you can order.</p>
        <IdvHint {...idv} />
      </div>
    );
  }

  const key = goalKey(item);
  return (
    <OrderForm
      itemKey={key}
      price={item.fuel}
      requestKey={crypto.randomUUID()}
      ask={item.ask ?? null}
      address={
        item.digital
          ? null
          : {
              saved: (await importedAddress()) ?? (await lastAddress(user.id)),
              notice: typeof result === "string" ? (ADDRESS_NOTICE[result] ?? null) : null,
              importHref:
                user.hcaId && hackClubAddressEnabled()
                  ? `/api/shop/address?item=${encodeURIComponent(key)}`
                  : null,
            }
      }
    />
  );
}
