import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import {
  BannedPill,
  EmptyPanel,
  FilterTabs,
  PageTitle,
  TableSkeleton,
  hrefWith,
  panel,
  td,
  th,
  theadRow,
} from "@/components/admin/AdminUI";
import { AirtablePreview } from "@/components/review/AirtablePreview";
import { SendAllToAirtable, SendToAirtable } from "@/components/review/SendToAirtable";
import { cx } from "@/components/ui/cx";
import {
  APPROVED_FILTERS,
  SEND_ALL_MAX,
  airtableEnabled,
  airtableRecordUrl,
  listApproved,
  parseApprovedFilter,
  type ApprovedFilter,
  type ApprovedRow,
} from "@/lib/airtable";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { reviewedHours } from "@/lib/projects";
import { reviewHref } from "@/lib/reviews";
import { formatHoursExact } from "@/lib/tiers";

export const metadata: Metadata = { title: "Approved · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function ApprovedPage({ searchParams }: Props) {
  return (
    <div className="space-y-6">
      <PageTitle title="Approved" />
      <Suspense fallback={<TableSkeleton />}>
        <Approved searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Approved({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const filter = parseApprovedFilter(params.filter);
  const rows = await listApproved(filter);
  const connected = airtableEnabled();
  const toSend = filter === "to_send" ? rows.filter((r) => !r.ownerBanned).length : 0;

  return (
    <div className="space-y-5">
      <FilterTabs
        label="Airtable status"
        items={APPROVED_FILTERS.map((f) => ({
          href: f.key === "to_send" ? "/admin/approved" : `/admin/approved?filter=${f.key}`,
          label: f.label,
          current: f.key === filter,
        }))}
      />

      {!connected && (
        <p className="rounded-lg border border-hc-yellow bg-hc-yellow/15 px-4 py-2.5 text-sm text-hc-dark">
          Airtable isn&apos;t connected yet. Add <span className="font-mono">AIRTABLE_TOKEN</span> in
          Orchard to turn on sending.
        </p>
      )}

      {connected && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-hc-dark/80">
            Once a row is in Airtable, check it and tick &quot;Submit to Unified YSWS&quot; there.
          </p>
          {toSend > 1 && (
            <SendAllToAirtable>
              {toSend > SEND_ALL_MAX ? `Send the first ${SEND_ALL_MAX}` : `Send all ${toSend} to Airtable`}
            </SendAllToAirtable>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyPanel>
          {filter === "to_send" ? "Nothing to send right now" : "Nothing here yet"}
        </EmptyPanel>
      ) : (
        <ApprovedTable
          rows={rows}
          connected={connected}
          filter={filter}
          openId={typeof params.preview === "string" ? params.preview : null}
        />
      )}
    </div>
  );
}

function ApprovedTable({
  rows,
  connected,
  filter,
  openId,
}: {
  rows: ApprovedRow[];
  connected: boolean;
  filter: ApprovedFilter;
  /** The review whose preview is open. */
  openId: string | null;
}) {
  const href = (preview?: string) =>
    hrefWith("/admin/approved", { filter: filter === "to_send" ? undefined : filter, preview });
  return (
    <div className={cx(panel, "overflow-x-auto")}>
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>
              Aircraft
            </th>
            <th scope="col" className={th}>
              Review
            </th>
            <th scope="col" className={cx(th, "text-right")}>
              Hours
            </th>
            <th scope="col" className={th}>
              Approved
            </th>
            <th scope="col" className={th}>
              <span className="sr-only">Airtable</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <Fragment key={r.reviewId}>
              <tr>
                <td className={cx(td, "max-w-72")}>
                  <Link
                    href={reviewHref(r.projectId, r.submissionId)}
                    className="block truncate font-medium hover:underline"
                  >
                    {r.title}
                  </Link>
                  <span className="block truncate text-xs text-hc-muted">{r.ownerName}</span>
                  {r.ownerBanned && <BannedPill />}
                  {!r.recordId && r.problem && (
                    <span className="mt-1 block text-xs text-cherry">{r.problem}</span>
                  )}
                </td>
                <td className={td}>{r.kind === "design" ? "Design" : "Build"}</td>
                <td className={cx(td, "text-right font-mono tabular-nums")}>
                  {formatHoursExact(reviewedHours(r))}
                </td>
                <td className={cx(td, "whitespace-nowrap font-mono text-xs text-hc-muted")}>
                  <time dateTime={r.approvedAt.toISOString()}>{formatDate(r.approvedAt)}</time>
                </td>
                <td className={cx(td, "text-right whitespace-nowrap")}>
                  {r.recordId ? (
                    <a
                      href={airtableRecordUrl(r.recordId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-hc-blue-dark hover:underline"
                    >
                      Open in Airtable
                    </a>
                  ) : (
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        href={href(r.reviewId === openId ? undefined : r.reviewId)}
                        scroll={false}
                        aria-expanded={r.reviewId === openId}
                        className="text-hc-blue-dark hover:underline"
                      >
                        {r.reviewId === openId ? "Hide" : "Preview"}
                      </Link>
                      {connected && <SendToAirtable reviewId={r.reviewId} />}
                    </div>
                  )}
                </td>
              </tr>
              {r.reviewId === openId && !r.recordId && (
                <tr>
                  <td colSpan={5} className="bg-mist p-4">
                    {/* On a phone the table scrolls sideways, but this stays put. */}
                    <div className="sticky left-4 w-[min(100%,calc(100vw-5rem))] rounded-lg border border-line bg-white">
                      <p className="border-b border-line px-4 py-3 text-sm font-medium">What goes to Airtable</p>
                      <Suspense fallback={<p className="px-4 py-3 text-sm text-hc-muted">Loading…</p>}>
                        <AirtablePreview submissionId={r.submissionId} reviewId={r.reviewId} />
                      </Suspense>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
