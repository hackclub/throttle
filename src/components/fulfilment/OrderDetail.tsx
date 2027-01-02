import Link from "next/link";
import { BannedPill, adminUserHref } from "@/components/admin/AdminUI";
import { CancelOrderForm, CountryPicker, DoneForm, SearchAgain } from "@/components/admin/OrderActions";
import { buttonClass } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { addressLines } from "@/lib/address";
import { formatDate } from "@/lib/format";
import type { AdminOrder } from "@/lib/orders";
import type { usualShop } from "@/lib/shop-items";
import { COUNTRIES } from "@/lib/sourcing/country";
import { orderHours } from "@/lib/sourcing/types";
import { formatUSD } from "@/lib/tiers";
import { BuyPanel, type Destination } from "./BuyPanel";
import { CopyText } from "./CopyField";
import { FocusHeading } from "./Flash";
import { ItemTile } from "./ItemTile";
import { buyer, countryLabel, countryOf } from "./order";
import { problemText, searchLinks, waited } from "./view";

type Props = {
  order: AdminOrder;
  me: string;
  now: number;
  /** Whether there's an AI key to search with. */
  searchOn: boolean;
  /** Where we usually buy it, if someone wrote that down. */
  usual: Awaited<ReturnType<typeof usualShop>>;
  nextHref: string;
  nextFocus: string;
};

/** One order to buy or send, from top to bottom. */
export function OrderDetail({ order, me, now, searchOn, usual, nextHref, nextFocus }: Props) {
  const { item } = order;
  // The size they picked is only in the name, like "$50 hardware grant".
  const grant = item?.grant && (/^\$(\d+) /.exec(order.itemName)?.[1] ?? item.grant);
  const moving = { orderId: order.id, nextHref, nextFocus };
  return (
    <article aria-label={`Order ${order.id}`} className="min-w-0 space-y-4 rounded-lg border border-line bg-white p-4 sm:p-5">
      <header className="flex gap-4">
        <ItemTile item={order.item} sizes="96px" className="size-16 sm:size-20" />
        <div className="min-w-0 flex-1 space-y-1 text-sm break-words">
          <FocusHeading id={order.id} className="text-xl leading-tight font-bold">
            {order.itemName}
          </FocusHeading>
          <p className="text-hc-muted">
            #{order.id} · <Fuel amount={order.fuel} /> · {orderHours(order.fuel)} h of work ·{" "}
            <time dateTime={order.createdAt.toISOString()}>{formatDate(order.createdAt)}</time>, {waited(order.createdAt, now)} ago
          </p>
          <p>
            <Link href={adminUserHref(order.makerNumber)} className="font-bold hover:underline">
              {order.makerName}
            </Link>{" "}
            {order.makerBanned && <BannedPill />}{" "}
            <span className="text-hc-muted">
              {order.makerLegalName} · <span className="wrap-anywhere">{order.makerEmail}</span>
            </span>
            {order.makerSlackId && (
              <>
                {" · "}
                <a
                  href={`https://hackclub.slack.com/team/${order.makerSlackId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-hc-blue-dark hover:underline"
                >
                  Slack
                </a>
              </>
            )}
          </p>
        </div>
      </header>

      {order.makerNote && (
        <div className="border-l-2 border-hc-yellow pl-3">
          <h3 className="text-xs text-hc-muted">{item?.ask ?? "Their note"}</h3>
          <p className="break-words whitespace-pre-line">{order.makerNote}</p>
        </div>
      )}

      {order.address ? (
        <Shipped
          order={order}
          me={me}
          now={now}
          searchOn={searchOn}
          usual={usual}
          nextHref={nextHref}
          nextFocus={nextFocus}
        />
      ) : (
        <section aria-label="What to send" className="space-y-3">
          <h3 className="text-lg font-bold">
            {grant ? `Send them a $${grant} grant on HCB.` : "Nothing to ship. Send it on Slack or by email."}
          </h3>
          <div className="flex flex-wrap gap-2">
            <CopyText text={order.makerEmail} data-copy-all>
              Copy their email
            </CopyText>
            {grant && (
              <a
                href="https://hcb.hackclub.com"
                target="_blank"
                rel="noopener noreferrer"
                data-buy
                className={buttonClass({ variant: "secondary", size: "sm" })}
              >
                Open HCB
                <Icon name="external" size={14} />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
          <DoneForm key={order.id} {...moving} />
        </section>
      )}

      <footer className="flex justify-end border-t border-line pt-3">
        <CancelOrderForm key={order.id} {...moving} fuel={order.fuel} />
      </footer>
    </article>
  );
}

function destination(order: AdminOrder): Destination | null {
  const a = order.address;
  if (!a || a === "unreadable") return null;
  const fields: [string, string][] = [
    ["Name", a.name],
    ["Street", a.line1],
    ["Line 2", a.line2],
    ["City", a.city],
    ["State", a.region],
    ["Postcode", a.postalCode],
    ["Country", a.country],
    ["Phone", a.phone],
  ];
  return { fields: fields.filter(([, value]) => value), all: addressLines(a).join("\n") };
}

function Shipped({ order, me, now, searchOn, usual, nextHref, nextFocus }: Props) {
  const { sourcing } = order;
  const country = countryOf(order);
  const name = countryLabel(order);
  const options = sourcing?.options ?? [];
  const { someoneElse, iOpened } = buyer(order, me, now);
  const links = <SearchLinks item={order.itemName} country={country} countryName={name} />;
  const panelOrder = {
    id: order.id,
    itemName: order.itemName,
    fuel: order.fuel,
    country,
    countryName: name ?? "them",
    email: order.makerEmail,
  };
  if (order.item?.buy === false) {
    return (
      <BuyPanel
        key={order.id}
        selfSend
        order={panelOrder}
        options={[]}
        address={destination(order)}
        someoneElse={null}
        iOpened={false}
        nextHref={nextHref}
        nextFocus={nextFocus}
      />
    );
  }

  let notice = null;
  if (!country) {
    notice = (
      <div className="space-y-2">
        <h3 className="text-lg font-bold">We couldn&apos;t tell the country from what they typed.</h3>
        <CountryPicker orderId={order.id} countries={COUNTRIES} />
        {links}
      </div>
    );
  } else if (options.length === 0) {
    if (!searchOn && (!sourcing || sourcing.problem === "no_key")) {
      notice = (
        <div className="space-y-1">
          <p>{problemText("no_key")}</p>
          {links}
        </div>
      );
    } else if (!sourcing) {
      // Older orders, from before we searched as they came in.
      notice = (
        <div className="space-y-2">
          <h3 className="text-lg font-bold">We haven&apos;t looked for this one yet.</h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SearchAgain orderId={order.id} label="Find sellers" primary />
            {links}
          </div>
        </div>
      );
    } else if (sourcing.status === "searching") {
      notice = (
        <div role="status" className="space-y-2">
          <p className="flex gap-3">
            <span
              aria-hidden
              className="mt-1 size-4 shrink-0 rounded-full border-2 border-line border-t-hc-dark motion-safe:animate-spin"
            />
            <span className="min-w-0 break-words">
              Finding shops that sell {order.itemName} and send to {name}. This can take a minute. You can work on
              another order meanwhile.
            </span>
          </p>
          {links}
        </div>
      );
    } else {
      notice = (
        <div className="space-y-2">
          <p>{problemText(sourcing.status === "done" ? "nothing_found" : sourcing.problem)}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {sourcing.problem !== "no_key" || searchOn ? <SearchAgain orderId={order.id} primary /> : null}
            {links}
          </div>
        </div>
      );
    }
  }

  const found = options.length > 0 && (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-hc-muted">
      <p>
        We found {options.length} {options.length === 1 ? "seller" : "sellers"}
        {sourcing?.finishedAt && (now - sourcing.finishedAt.getTime() < 60_000 ? ", just now" : `, ${waited(sourcing.finishedAt, now)} ago`)}
      </p>
      <SearchAgain orderId={order.id} />
      {links}
    </div>
  );

  return (
    <div className="space-y-3">
      {usual && <UsualShop {...usual} />}
      <BuyPanel
        key={order.id}
        order={panelOrder}
        options={options}
        address={destination(order)}
        someoneElse={someoneElse && `${someoneElse.by} opened a seller's page ${someoneElse.ago} ago`}
        iOpened={iOpened}
        nextHref={nextHref}
        nextFocus={nextFocus}
        notice={notice}
        found={found || undefined}
      />
    </div>
  );
}

function UsualShop({ vendor, url, costCents, shippingCents }: NonNullable<Props["usual"]>) {
  const price = [
    costCents !== null && formatUSD(costCents),
    shippingCents !== null && `${formatUSD(shippingCents)} shipping`,
  ]
    .filter(Boolean)
    .join(" + ");
  return (
    <p className="text-sm break-words">
      Our usual shop:{" "}
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-hc-blue-dark hover:underline">
        {vendor}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {price && `, ${price}`}
    </p>
  );
}

function SearchLinks({ item, country, countryName }: { item: string; country: string | null; countryName: string | null }) {
  return (
    <p className="text-sm text-hc-muted">
      Search it yourself:{" "}
      {searchLinks(item, country, countryName).map((link, i) => (
        <span key={link.url}>
          {i > 0 && ", "}
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-hc-blue-dark hover:underline"
          >
            {link.label}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </span>
      ))}
    </p>
  );
}
