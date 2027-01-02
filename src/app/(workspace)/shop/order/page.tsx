import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { Pass } from "@/components/shop/GoalPass";
import { ItemPicture } from "@/components/shop/ItemPicture";
import { OrderForm } from "@/components/shop/OrderForm";
import { OPTION_ROW, optionClass } from "@/components/shop/options";
import { IdvHint } from "@/components/submit/IdvChecklist";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import { hackClubAddressEnabled, importedAddress } from "@/lib/address";
import { isIdvVerified, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import type { User } from "@/lib/db/schema";
import { lastAddress } from "@/lib/orders";
import { goalKey, type ShopItem } from "@/lib/shop";
import { findForSale } from "@/lib/shop-items";
import { FUEL_PER_HOUR, formatHours } from "@/lib/tiers";

export const metadata: Metadata = { title: "Order · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const ADDRESS_NOTICE: Record<string, string> = {
  filled: "filled in from Hack Club, just check if its right",
  none: "you dont have an address saved on Hack Club yet, so just type it in here",
  failed: "we couldnt get your address from Hack Club, so just type it in here",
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
  const item = typeof params.item === "string" ? await findForSale(params.item) : undefined;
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
        {item.options && (
          <nav aria-label="Version" className={cx(OPTION_ROW, "max-w-60")}>
            {item.options.map((option, at) => {
              const chosen = option.id === (item.option ?? item.options?.[0].id);
              return (
                <Link
                  key={option.id}
                  href={`/shop/order?item=${at ? `${item.id}:${option.id}` : item.id}`}
                  replace
                  scroll={false}
                  aria-current={chosen || undefined}
                  className={optionClass(chosen)}
                >
                  {option.label}
                </Link>
              );
            })}
          </nav>
        )}
        {item.digital && (
          <p className="mt-2 text-sm text-hc-dark/80">
            {item.grant
              ? `we'll send it to ${user.email}, so we dont need your address`
              : "we'll send it on Slack or email, so we dont need your address"}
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
        you need {short.toLocaleString("en-US")} more fuel for this, thats about{" "}
        {formatHours(short / FUEL_PER_HOUR)} of building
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
        <p className="font-bold">you need to be ID verified to order</p>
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
