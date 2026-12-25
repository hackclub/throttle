import { buttonClass } from "@/components/ui/Button";
import { ADDRESSES_URL, type DetailsStatus } from "@/lib/hca-details";
import type { CheckItem } from "./Checklist";

const VALUES: Record<Exclude<DetailsStatus, "off">, string> = {
  shared: "shared",
  no_address: "no address yet",
  not_shared: "not yet",
  unknown: "couldn't check",
};

/** Empty while the feature is off, so nobody sees a step they can't do. */
export function detailsChecklistItems(status: DetailsStatus): CheckItem[] {
  if (status === "off") return [];
  return [{ label: "Birthday and address shared", ok: status === "shared", value: VALUES[status] }];
}

export function DetailsHint({ status }: { status: DetailsStatus }) {
  if (status === "no_address") {
    return (
      <p className="mt-3 text-sm text-hc-dark/70">
        <a
          href={ADDRESSES_URL}
          target="_blank"
          rel="noreferrer"
          className="text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark"
        >
          Add your address
        </a>{" "}
        on Hack Club Auth, then reload this page.
      </p>
    );
  }
  if (status !== "not_shared") return null;
  return (
    <div className="mt-3 space-y-3 text-sm text-hc-dark/70">
      <p>
        Every approved project needs your birthday and address. Sign in again to share them from Hack
        Club, then come back here. Reviewers and other makers can&apos;t see them.
      </p>
      {/* A plain link, because it leaves for Hack Club Auth. */}
      <a href="/api/auth/hackclub" className={buttonClass({ variant: "secondary", size: "sm" })}>
        Sign in again
      </a>
    </div>
  );
}
