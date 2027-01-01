import { bonusesForReview } from "@/lib/maker-streak";
import { FuelBreakdown } from "./money";

/** What an approved Build Review paid: its fuel and the saved bonuses on top. */
export async function PaidFuel({ reviewId, fuel }: { reviewId: string; fuel: number }) {
  // Streak first, the same order as the previews.
  const lines = (await bonusesForReview(reviewId)).toSorted((a, b) => b.kind.localeCompare(a.kind));
  return <FuelBreakdown base={fuel} lines={lines} />;
}
