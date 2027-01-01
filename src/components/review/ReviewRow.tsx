import Link from "next/link";
import type { ReactNode } from "react";
import { ReviewTexts } from "@/components/review/ReviewTexts";
import { PaidFuel } from "@/components/streaks/SavedBonuses";
import { Icon } from "@/components/ui/Icon";
import { SubmissionPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import { formatDate, formatDateTime } from "@/lib/format";
import type { PastReview } from "@/lib/admin";
import { reviewedHours, reviewedTier } from "@/lib/projects";
import { reviewHref, type HistoryReview } from "@/lib/reviews";
import { formatHoursExact, formatUSD } from "@/lib/tiers";

const link = "text-hc-blue-dark hover:underline";

/** One line with the start of the reason. Opens to everything the reviewer wrote. */
export function ReviewRow({
  review: r,
  title,
  about,
  links,
  narrow = false,
  open = false,
}: {
  review: Omit<PastReview, "title" | "ownerName" | "ownerNumber">;
  title: ReactNode;
  about?: ReactNode;
  links: ReactNode;
  /** Keeps the phone layout, for places without much room. */
  narrow?: boolean;
  open?: boolean;
}) {
  return (
    <details className="group" open={open}>
      <summary
        className={cx(
          "grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-1.5 px-5 py-3.5 text-sm transition-colors hover:bg-mist focus-visible:bg-mist focus-visible:outline-none [&::-webkit-details-marker]:hidden",
          !narrow && "lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_5.5rem_9rem_1rem]",
        )}
      >
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-medium">
            {narrow && (
              <Icon
                name="chevron-right"
                size={14}
                className="shrink-0 text-hc-muted transition-transform group-open:rotate-90"
              />
            )}
            <span className="truncate">{title}</span>
          </span>
          {about && <span className="block truncate text-xs text-hc-muted">{about}</span>}
        </span>
        <span
          className={cx(
            "col-span-2 row-start-2 line-clamp-2 break-words text-hc-dark/80",
            narrow ? "group-open:hidden" : "lg:col-span-1 lg:row-start-auto",
          )}
        >
          {r.justification}
        </span>
        <span className="text-right font-mono tabular-nums">
          <span className="block">{formatHoursExact(reviewedHours(r))}</span>
          {r.hoursOverride !== null && (
            <span className="block text-xs text-hc-muted">was {formatHoursExact(r.hoursSubmitted)}</span>
          )}
        </span>
        <span
          className={cx(
            "col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-hc-muted",
            !narrow && "lg:col-span-1 lg:block lg:space-y-1",
          )}
        >
          <SubmissionPill status={r.result} />
          <span className={narrow ? undefined : "lg:block"}>
            {r.reviewerName ?? "unknown"} · <time dateTime={r.createdAt.toISOString()}>{formatDate(r.createdAt)}</time>
          </span>
        </span>
        {!narrow && (
          <Icon
            name="chevron-right"
            size={16}
            className="mt-0.5 hidden text-hc-muted transition-transform group-open:rotate-90 lg:block"
          />
        )}
      </summary>
      <div className="space-y-4 border-t border-line bg-mist px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          {links}
          <span className="text-hc-dark/80">
            Tier {reviewedTier(r)}
            {r.tierOverride !== null && ` (was ${r.tier})`}
          </span>
          {r.result === "approved" && (
            <span className="text-hc-dark/80">
              {r.kind === "design" ? `${formatUSD(r.grantCents)} grant` : <PaidFuel reviewId={r.id} fuel={r.fuel} />}
            </span>
          )}
          <span className="text-hc-muted">{formatDateTime(r.createdAt)}</span>
        </div>
        <div className="max-w-4xl space-y-4">
          <ReviewTexts review={r} />
        </div>
      </div>
    </details>
  );
}

/** What was said about a project before, for whoever is reviewing it now. The newest one starts open. */
export function PreviousReviews({ title, reviews }: { title: string; reviews: HistoryReview[] }) {
  if (reviews.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">
        {title} <span className="text-hc-muted tabular-nums">({reviews.length})</span>
      </h2>
      <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {reviews.map((r, i) => (
          <li key={r.id}>
            <ReviewRow
              review={r}
              title={r.kind === "design" ? "Design Review" : "Build Review"}
              links={
                <Link href={reviewHref(r.projectId, r.submissionId)} className={link}>
                  See what they sent in
                </Link>
              }
              narrow
              open={i === 0}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
