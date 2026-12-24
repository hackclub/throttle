import type { ReactNode } from "react";
import { Fuel } from "@/components/ui/Fuel";
import type { Project } from "@/lib/db/schema";
import type { PublicReview } from "@/lib/projects";
import { formatHoursExact, formatUSD, fuelFor } from "@/lib/tiers";

const FUNDED: Project["status"][] = ["parts_funded", "flight_review", "flight_returned", "airborne"];

type Props = {
  status: Project["status"];
  approvedDesign: PublicReview | null;
  approvedFlight: PublicReview | null;
};

/** What reviewers have approved so far. Shows nothing before that, never an estimate. */
export function GrantReadout({ status, approvedDesign, approvedFlight }: Props) {
  if (!FUNDED.includes(status) || !approvedDesign) return null;
  const flown = status === "airborne" ? approvedFlight : null;
  const unused = approvedDesign.unusedHours;

  return (
    <section className="rounded-lg border border-line bg-white">
      <h2 className="px-5 pt-4 text-sm font-medium">Payout</h2>
      <div className="divide-y divide-line">
        <Row
          label="Parts grant"
          note={approvedDesign.grantCents > 0 ? "On an HCB card" : "You didn't need one"}
        >
          {formatUSD(approvedDesign.grantCents)}
        </Row>
        {flown ? (
          <Row label="Fuel" note="For the shop">
            <Fuel amount={flown.fuel} />
          </Row>
        ) : (
          unused > 0 && (
            <Row
              label="Fuel from unused design hours"
              note={`${formatHoursExact(unused)} your grant didn't use. You get this after Build Review.`}
            >
              <Fuel amount={fuelFor(unused)} />
            </Row>
          )
        )}
      </div>
    </section>
  );
}

function Row({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <div className="px-5 py-4">
      <p className="text-xs text-hc-muted">{label}</p>
      <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-hc-dark">{children}</p>
      <p className="mt-1 text-xs text-hc-muted">{note}</p>
    </div>
  );
}
