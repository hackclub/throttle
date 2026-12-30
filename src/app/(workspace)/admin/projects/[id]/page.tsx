import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  BackLink,
  BannedPill,
  DetailList,
  Section,
  TableSkeleton,
  adminUserHref,
  panel,
} from "@/components/admin/AdminUI";
import { StaffNotes } from "@/components/admin/StaffNotes";
import { TierForm } from "@/components/admin/TierForm";
import { AboutProject, HistoryPanel } from "@/components/review/ReviewPanels";
import { Button } from "@/components/ui/Button";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import { getAdminProject } from "@/lib/admin";
import { airtableEnabled } from "@/lib/airtable";
import { requireAdmin } from "@/lib/auth/session";
import { CATEGORY_LABEL } from "@/lib/categories";
import { getLikeState, isStaffPick } from "@/lib/explore";
import { formatDate } from "@/lib/format";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { getProjectHistory, reviewHref } from "@/lib/reviews";
import { listNotes } from "@/lib/staff-notes";
import { isInReview } from "@/lib/status";
import { formatHours } from "@/lib/tiers";
import { setStaffPick } from "../actions";
import { TIER_EDITABLE_STATUSES } from "../form-state";

export const metadata: Metadata = { title: "Project · Admin · Throttle" };

type Props = { params: Promise<{ id: string }> };

export default function AdminProjectPage({ params }: Props) {
  return (
    <div className="space-y-6">
      <BackLink href="/admin/projects">Projects</BackLink>
      <Suspense fallback={<TableSkeleton />}>
        <ProjectDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ProjectDetail({ params }: Props) {
  await requireAdmin();
  const project = await getAdminProject((await params).id);
  if (!project) notFound();
  const [history, notes, picked, onExplore] = await Promise.all([
    getProjectHistory(project.id, true),
    listNotes({ projectId: project.id }),
    isStaffPick(project.id),
    getLikeState(project.id, null).then(Boolean),
  ]);
  const repo = parseRepoUrl(project.repoUrl);
  const canSetTier = (TIER_EDITABLE_STATUSES as readonly string[]).includes(project.status);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl font-bold break-words">{project.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
            <StatusPill status={project.status} />
            <span className="text-hc-muted">by</span>
            <Link href={adminUserHref(project.ownerNumber)} className="hover:underline">
              {project.ownerName}
            </Link>
            {project.ownerBanned && <BannedPill />}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href={`/projects/${project.id}`} variant="secondary" size="sm">
            Project page
          </Button>
          {project.submissionId && (
            <Button
              href={reviewHref(project.id)}
              variant={isInReview(project.status) ? "primary" : "secondary"}
              size="sm"
            >
              {isInReview(project.status) ? "Review it" : "Last review"}
            </Button>
          )}
          <form action={setStaffPick}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="picked" value={String(!picked)} />
            <Button type="submit" variant="secondary" size="sm" disabled={!picked && !onExplore}>
              {picked ? "Remove from staff picks" : "Add to staff picks"}
            </Button>
          </form>
        </div>
        {!picked && !onExplore && (
          <p className="basis-full text-right text-xs text-hc-muted">
            {project.status === "rejected" || project.ownerBanned
              ? "it isn't shown on Explore"
              : "needs a cover image and a journal entry first"}
          </p>
        )}
      </header>

      <AboutProject project={project} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Details">
          <div className={cx(panel, "px-5 py-4")}>
            <DetailList
              items={[
                ["Category", CATEGORY_LABEL[project.category]],
                [
                  "Tier",
                  canSetTier ? (
                    <TierForm key="tier" projectId={project.id} tier={project.tier} />
                  ) : (
                    <TierPill key="tier" tier={project.tier} />
                  ),
                ],
                ["Design time", formatHours(project.designMinutes, "minutes")],
                ["Build time", formatHours(project.buildMinutes, "minutes")],
                [
                  "Repo",
                  repo && (
                    <a
                      key="repo"
                      href={repoWebUrl(repo)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-hc-blue-dark hover:underline"
                    >
                      {repoWebUrl(repo).replace("https://", "")}
                    </a>
                  ),
                ],
                ["Created", formatDate(project.createdAt)],
                ["Updated", formatDate(project.updatedAt)],
              ]}
            />
          </div>
        </Section>

        <Section title="Notes">
          <div className={panel}>
            <StaffNotes target={{ projectId: project.id }} notes={notes} />
          </div>
        </Section>
      </div>

      <HistoryPanel
        reviews={history.history}
        entries={history.entries}
        hackatime={history.hackatime}
        showAirtable={airtableEnabled()}
        audit={history.audit}
        ownerEmail={project.ownerEmail}
      />
    </div>
  );
}
