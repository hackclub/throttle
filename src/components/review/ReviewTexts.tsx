import type { Review } from "@/lib/db/schema";

/** Everything the reviewer wrote. Staff only: just the feedback is shown to the maker. */
export function ReviewTexts({
  review,
}: {
  review: Pick<Review, "technicalFeatures" | "justification" | "hoursChangeReason" | "feedback">;
}) {
  const texts = [
    ["Technical features (internal)", review.technicalFeatures],
    ["Additional justification (internal)", review.justification],
    ["Deflation justification (internal)", review.hoursChangeReason],
    ["Feedback to builder", review.feedback],
  ] as const;
  return texts.map(
    ([label, text]) =>
      text && (
        <div key={label} className="space-y-1">
          <p className="text-xs font-medium text-hc-muted">{label}</p>
          <p className="text-sm break-words whitespace-pre-line text-hc-dark">{text}</p>
        </div>
      ),
  );
}
