import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BannedPill, ShadowBannedPill, adminUserHref } from "@/components/admin/AdminUI";
import { ClaimOnOpen } from "@/components/review/ClaimOnOpen";
import { AboutProject, HistoryPanel, JournalPanel, SubmissionPanel } from "@/components/review/ReviewPanels";
import { PreviousReviews } from "@/components/review/ReviewRow";
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace";
import { IdvPill, NewMemberPill, SubmissionPill } from "@/components/ui/Pill";
import { airtableEnabled } from "@/lib/airtable";
import { appUrl } from "@/lib/auth/hackclub";
import { requireReviewer } from "@/lib/auth/session";
import { fetchCommits } from "@/lib/commits";
import type { DesignSubmissionData } from "@/lib/db/schema";
import { formatDuration } from "@/lib/format";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { journalFacts, journalSummary } from "@/lib/justification";
import { latestApprovedReview, reviewableEntries, reviewableHackatime, reviewableMinutes } from "@/lib/projects";
import { profileHref } from "@/lib/profiles";
import { currentSubmissionId, getReviewDetail, nextPendingProject, reviewHref } from "@/lib/reviews";
import { bonusPercents } from "@/lib/streak-bonuses";
import { RESOLUTION_ENDS, streakDay } from "@/lib/streaks";
import { minutesToHours, toTier } from "@/lib/tiers";

export const metadata: Metadata = { title: "Review · Throttle" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ReviewPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function ReviewSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="h-14 rounded-lg border border-line bg-white" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-96 rounded-lg border border-line bg-white lg:col-span-2" />
        <div className="h-[560px] rounded-lg border border-line bg-white" />
      </div>
    </div>
  );
}

async function Review({ params, searchParams }: Props) {
  const user = await requireReviewer();
  const { id } = await params;
  const current = await currentSubmissionId(id);
  const asked = (await searchParams).submission;
  if (current !== null && asked === current) redirect(reviewHref(id));
  // Links used to have the submission's id where the project's number is now.
  const submissionId = current === null ? id : typeof asked === "string" ? asked : current;
  const detail = await getReviewDetail(submissionId, user.role === "admin");
  if (!detail) notFound();
  if (current === null) redirect(reviewHref(detail.project.id, submissionId));
  if (detail.project.id !== id) notFound();

  const { submission, project, owner, claim } = detail;
  const adminEmail = user.role === "admin" ? owner.email : undefined;
  const kind = submission.kind;
  // A reviewer never hears that their own aircraft is shadow banned.
  const showShadowBan = detail.shadowBanned && (user.role === "admin" || owner.id !== user.id);
  const pending = submission.status === "pending";
  const unshipped = submission.status === "unshipped";

  const phaseEntries = reviewableEntries(detail.entries, submission);
  const journalUrl = `${appUrl()}/projects/${project.id}`;
  const hackatime = reviewableHackatime(detail.hackatime, submission);
  const facts = journalFacts(phaseEntries, hackatime, journalUrl);
  const hoursSubmitted = minutesToHours(reviewableMinutes(detail.entries, detail.hackatime, submission));

  const costCents =
    kind === "design" ? (submission.data as DesignSubmissionData).costCents : undefined;
  const design = kind === "flight" ? await latestApprovedReview(project.id, "design") : null;
  const unusedHours = design?.unusedHours ?? 0;
  // At Design Review it's only a preview: their streak can still grow before Build Review.
  const percents = pending
    ? await bonusPercents(owner.id, project.createdAt, kind === "flight" ? submission.createdAt : new Date())
    : undefined;
  const resolutionOpen = percents?.resolution === "open" && streakDay(new Date(), null) <= RESOLUTION_ENDS;
  // Approving saves these with the review.
  const commits = pending
    ? await fetchCommits(project.repoUrl, { since: design?.createdAt ?? null, until: submission.createdAt })
    : null;

  const queueHref = `/admin/reviews?kind=${kind}`;
  const skipTo = await nextPendingProject(kind, user.id, {
    excludeId: submission.id,
    after: submission.createdAt,
  });
  const repo = parseRepoUrl(project.repoUrl);
  const otherClaim = pending && claim && claim.byId !== user.id ? claim : null;

  return (
    <>
      {pending && <ClaimOnOpen submissionId={submission.id} />}
      <ReviewWorkspace
        key={submission.id}
        submissionId={submission.id}
        kind={kind}
        title={project.title}
        makerName={owner.name}
        makerHref={user.role === "admin" ? adminUserHref(owner.number) : profileHref(owner.number)}
        makerEmail={adminEmail}
        makerIdv={<>{owner.banned && <BannedPill />}{showShadowBan && <ShadowBannedPill />}<IdvPill status={owner.idvStatus} /><NewMemberPill isNew={owner.newToHackClub} /></>}
        waiting={pending ? `waiting ${formatDuration(detail.waitingSeconds)}` : unshipped ? "unshipped" : "decided"}
        repoUrl={repo ? repoWebUrl(repo) : null}
        queueHref={queueHref}
        skipHref={skipTo ? reviewHref(skipTo) : queueHref}
        banner={
          submission.id !== current ? (
            <div className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm text-hc-dark">
              This is an earlier submission.{" "}
              <Link href={reviewHref(id)} className="text-hc-blue-dark hover:underline">
                Open the newest one
              </Link>
            </div>
          ) : otherClaim && (
            <div className="rounded-lg border border-hc-yellow bg-hc-yellow/15 px-4 py-2.5 text-sm text-hc-dark">
              <span className="font-medium">{otherClaim.byName}</span> is reviewing this (claimed{" "}
              <span className="font-mono tabular-nums">{formatDuration(otherClaim.ageSeconds)}</span>{" "}
              ago). You can still look.
            </div>
          )
        }
        about={
          <>
            <AboutProject project={project} />
            <PreviousReviews
              title={submission.id === current ? "Previous reviews" : "Other reviews"}
              reviews={detail.history.filter((r) => r.submissionId !== submission.id)}
            />
          </>
        }
        panels={{
          journal: <JournalPanel entries={phaseEntries} hackatime={hackatime} />,
          submission: <SubmissionPanel submission={submission} />,
          history: (
            <HistoryPanel
              reviews={detail.history}
              entries={detail.entries}
              hackatime={detail.hackatime}
              showAirtable={user.role === "admin" && airtableEnabled()}
              audit={detail.audit}
              ownerEmail={adminEmail}
            />
          ),
        }}
        decidedNote={
          pending ? null : (
            <div className="space-y-2 rounded-lg border border-line bg-white px-5 py-4 text-sm">
              <SubmissionPill status={submission.status} />
              <p className="text-hc-dark/80">
                {unshipped ? (
                  "The maker took this back to change something. It joins the queue again when they resubmit."
                ) : (
                  <>
                    This submission has already been decided. See History for the review
                    {submission.status === "approved" && " and the text for Airtable"}.
                  </>
                )}
              </p>
            </div>
          )
        }
        hoursSubmitted={hoursSubmitted}
        journal={{
          url: journalUrl,
          summary: journalSummary(kind, facts),
          lapseHours: facts.lapseHours,
          hackatimeHours: facts.hackatimeHours,
          aiHours: facts.aiHours,
          commits,
        }}
        projectTier={toTier(project.tier)}
        costCents={costCents}
        unusedHours={unusedHours}
        percents={percents}
        resolutionOpen={resolutionOpen}
      />
    </>
  );
}
