import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BannedPill, adminUserHref } from "@/components/admin/AdminUI";
import { ClaimOnOpen } from "@/components/review/ClaimOnOpen";
import { AboutProject, HistoryPanel, JournalPanel, SubmissionPanel } from "@/components/review/ReviewPanels";
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace";
import { IdvPill, NewMemberPill, SubmissionPill } from "@/components/ui/Pill";
import { airtableEnabled } from "@/lib/airtable";
import { appUrl } from "@/lib/auth/hackclub";
import { requireReviewer } from "@/lib/auth/session";
import { fetchCommits } from "@/lib/commits";
import type { DesignSubmissionData } from "@/lib/db/schema";
import { formatDate, formatDuration } from "@/lib/format";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { entryAnchor, journalFacts, journalSummary } from "@/lib/justification";
import { latestApprovedReview, reviewableEntries, reviewableHackatime, reviewableMinutes } from "@/lib/projects";
import { profileHref } from "@/lib/profiles";
import { getReviewDetail, nextPendingId } from "@/lib/reviews";
import { formatHoursExact, minutesToHours, toTier } from "@/lib/tiers";

export const metadata: Metadata = { title: "Review · Throttle" };

type Props = { params: Promise<{ id: string }> };

export default function ReviewPage({ params }: Props) {
  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <Review params={params} />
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

async function Review({ params }: Props) {
  const user = await requireReviewer();
  const { id } = await params;
  const detail = await getReviewDetail(id, user.role === "admin");
  if (!detail) notFound();

  const { submission, project, owner, claim } = detail;
  const adminEmail = user.role === "admin" ? owner.email : undefined;
  const kind = submission.kind;
  const pending = submission.status === "pending";

  const phaseEntries = reviewableEntries(detail.entries, submission);
  const journalUrl = `${appUrl()}/projects/${project.id}`;
  const hackatime = reviewableHackatime(detail.hackatime, submission);
  const facts = journalFacts(phaseEntries, hackatime, journalUrl);
  const hoursSubmitted = minutesToHours(reviewableMinutes(detail.entries, detail.hackatime, submission));

  const costCents =
    kind === "design" ? (submission.data as DesignSubmissionData).costCents : undefined;
  const design = kind === "flight" ? await latestApprovedReview(project.id, "design") : null;
  const unusedHours = design?.unusedHours ?? 0;
  // Approving saves these with the review.
  const commits = pending
    ? await fetchCommits(project.repoUrl, { since: design?.createdAt ?? null, until: submission.createdAt })
    : null;

  const queueHref = `/admin/reviews?kind=${kind}`;
  const skipId = await nextPendingId(kind, user.id, {
    excludeId: submission.id,
    after: submission.createdAt,
  });
  const repo = parseRepoUrl(project.repoUrl);
  const otherClaim = pending && claim && claim.byId !== user.id ? claim : null;

  return (
    <>
      {pending && <ClaimOnOpen submissionId={submission.id} />}
      <ReviewWorkspace
        submissionId={submission.id}
        kind={kind}
        title={project.title}
        makerName={owner.name}
        makerHref={user.role === "admin" ? adminUserHref(owner.number) : profileHref(owner.number)}
        makerEmail={adminEmail}
        makerIdv={<>{owner.banned && <BannedPill />}<IdvPill status={owner.idvStatus} /><NewMemberPill isNew={owner.newToHackClub} /></>}
        waiting={pending ? `waiting ${formatDuration(detail.waitingSeconds)}` : "decided"}
        repoUrl={repo ? repoWebUrl(repo) : null}
        queueHref={queueHref}
        skipHref={skipId ? `/admin/reviews/${skipId}` : queueHref}
        banner={
          otherClaim && (
            <div className="rounded-lg border border-hc-yellow bg-hc-yellow/15 px-4 py-2.5 text-sm text-hc-dark">
              <span className="font-medium">{otherClaim.byName}</span> is reviewing this (claimed{" "}
              <span className="font-mono tabular-nums">{formatDuration(otherClaim.ageSeconds)}</span>{" "}
              ago). You can still look.
            </div>
          )
        }
        about={<AboutProject project={project} />}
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
                This submission has already been decided. See History for the review
                {submission.status === "approved" && " and the text for Airtable"}.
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
          entries: phaseEntries.toReversed().map((e) => ({
            id: e.id,
            url: `${journalUrl}#${entryAnchor(e.id)}`,
            label: `${formatDate(e.createdAt)}, ${formatHoursExact(minutesToHours(e.minutes))}`,
            start: e.body.replace(/[#*_`>\s]+/g, " ").trim().slice(0, 120),
          })),
        }}
        projectTier={toTier(project.tier)}
        costCents={costCents}
        unusedHours={unusedHours}
      />
    </>
  );
}
