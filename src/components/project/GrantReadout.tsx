import type { ReactNode } from "react";
import { FuelBreakdown, previewBonuses } from "@/components/streaks/money";
import { PaidFuel } from "@/components/streaks/SavedBonuses";
import type { Project } from "@/lib/db/schema";
import type { PublicReview } from "@/lib/projects";
import { bonusPercents } from "@/lib/streak-bonuses";
import { formatHoursExact, formatUSD, fuelFor } from "@/lib/tiers";

const FUNDED: Project["status"][] = ["parts_funded", "flight_review", "flight_returned", "airborne"];

type Props = {
  status: Project["status"];
  approvedDesign: PublicReview | null;
  approvedFlight: PublicReview | null;
  ownerId: string;
  projectCreatedAt: Date;
  /** When the Build Review that's waiting was sent in, if one is. */
  submittedAt: Date | null;
};

/** What reviewers have approved so far. Shows nothing before that, never an estimate. */
export async function GrantReadout({
  status,
  approvedDesign,
  approvedFlight,
  ownerId,
  projectCreatedAt,
  submittedAt,
}: Props) {
  if (!FUNDED.includes(status) || !approvedDesign) return null;
  const flown = status === "airborne" ? approvedFlight : null;
  const unused = approvedDesign.unusedHours;
  const unusedFuel = fuelFor(unused);
  const bonuses =
    !flown && unused > 0
      ? previewBonuses(unusedFuel, await bonusPercents(ownerId, projectCreatedAt, submittedAt ?? new Date()))
      : [];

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
            <PaidFuel reviewId={flown.id} fuel={flown.fuel} />
          </Row>
        ) : (
          unused > 0 && (
            <Row
              label="Fuel from unused design hours"
              note={`${formatHoursExact(unused)} your grant didn't use. You get this after Build Review.${
                bonuses.length > 0 ? " Bonuses are as they stand today." : ""
              }`}
            >
              <FuelBreakdown base={unusedFuel} lines={bonuses} />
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
      <div className="mt-1.5 font-mono text-sm font-bold tabular-nums text-hc-dark">{children}</div>
      <p className="mt-1 text-xs text-hc-muted">{note}</p>
    </div>
  );
}
