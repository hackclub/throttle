import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  EmptyPanel,
  FilterTabs,
  PageTitle,
  Pager,
  SearchForm,
  TableSkeleton,
  adminProjectHref,
  adminUserHref,
  hrefWith,
  panel,
} from "@/components/admin/AdminUI";
import { ReviewRow } from "@/components/review/ReviewRow";
import { cx } from "@/components/ui/cx";
import {
  PAST_REVIEW_FILTERS,
  listPastReviews,
  parsePage,
  parsePastReviewFilter,
  parseQuery,
  type PastReview,
} from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { reviewHref } from "@/lib/reviews";

export const metadata: Metadata = { title: "Past reviews · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const BASE = "/admin/history";

export default function PastReviewsPage({ searchParams }: Props) {
  return (
    <div className="space-y-6">
      <PageTitle title="Past reviews" />
      <Suspense fallback={<TableSkeleton />}>
        <PastReviews searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PastReviews({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const filter = parsePastReviewFilter(params.filter);
  const q = parseQuery(params.q);
  const result = await listPastReviews({ filter, q, page: parsePage(params.page) });
  const kept = filter === "all" ? undefined : filter;

  return (
    <div className="space-y-5">
      <FilterTabs
        label="Review result"
        items={PAST_REVIEW_FILTERS.map((f) => ({
          href: hrefWith(BASE, { filter: f.key === "all" ? undefined : f.key, q }),
          label: f.label,
          current: f.key === filter,
        }))}
      />
      <SearchForm
        key={q}
        action={BASE}
        q={q}
        placeholder="Aircraft, maker or reviewer"
        keep={kept ? { filter: kept } : {}}
      />
      {result.rows.length === 0 ? (
        <EmptyPanel>{q ? "No reviews match that" : "No reviews here yet"}</EmptyPanel>
      ) : (
        <ol className={cx(panel, "divide-y divide-line overflow-hidden")}>
          {result.rows.map((r) => (
            <li key={r.id}>
              <PastReviewRow review={r} />
            </li>
          ))}
        </ol>
      )}
      <Pager
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        noun={result.total === 1 ? "review" : "reviews"}
        hrefFor={(page) => hrefWith(BASE, { filter: kept, q, page: page > 1 ? page : undefined })}
      />
    </div>
  );
}

const link = "text-hc-blue-dark hover:underline";

function PastReviewRow({ review: r }: { review: PastReview }) {
  return (
    <ReviewRow
      review={r}
      title={r.title}
      about={`#${r.projectId} · ${r.kind === "design" ? "Design" : "Build"} · ${r.ownerName}`}
      links={
        <>
          <Link href={reviewHref(r.projectId, r.submissionId)} className={link}>
            Open the review
          </Link>
          <Link href={adminProjectHref(r.projectId)} className={link}>
            Project
          </Link>
          <Link href={adminUserHref(r.ownerNumber)} className={link}>
            Maker
          </Link>
        </>
      }
    />
  );
}
