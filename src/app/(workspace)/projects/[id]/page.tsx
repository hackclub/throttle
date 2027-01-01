import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { BomEditor } from "@/components/project/BomEditor";
import { CopyForGitHub } from "@/components/project/CopyForGitHub";
import { DeleteProjectControl } from "@/components/project/DeleteProjectControl";
import { NewProjectForm } from "@/components/project/NewProjectForm";
import { FlightLogComposer } from "@/components/project/FlightLogComposer";
import { FlightLogFeed } from "@/components/project/FlightLogFeed";
import { FlightStepper } from "@/components/project/FlightStepper";
import { HackatimeLinks } from "@/components/project/HackatimeLinks";
import { GrantReadout } from "@/components/project/GrantReadout";
import { NextStep, NextStepSkeleton } from "@/components/project/NextStep";
import { ShareBar } from "@/components/project/ShareBar";
import { ProjectTitle } from "@/components/project/ProjectTitle";
import { ProjectTabs, parseTab } from "@/components/project/ProjectTabs";
import { SubmissionsList } from "@/components/project/SubmissionsList";
import { RepoLinkEditor } from "@/components/project/RepoLinkEditor";
import { REPO_EDITABLE_STATUSES } from "@/app/(workspace)/projects/form-state";
import { LikeButton } from "@/components/explore/LikeButton";
import { ScrollToEntry } from "@/components/explore/ScrollToEntry";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { appUrl } from "@/lib/auth/hackclub";
import { getCurrentUser, isReviewer } from "@/lib/auth/session";
import { CATEGORY_LABEL } from "@/lib/categories";
import { isShadowBanned } from "@/lib/db/bans";
import { getLikeState } from "@/lib/explore";
import { profileHref } from "@/lib/profiles";
import { hackatimeStatus } from "@/lib/hackatime";
import { journalMarkdown } from "@/lib/journal-md";
import { lapseStatus } from "@/lib/lapse";
import {
  canDeleteEntry,
  canDeleteProject,
  canEditDetails,
  canEdit,
  canViewLapses,
  canViewPrivate,
  getProject,
  minutesByPhase,
  withoutLapses,
} from "@/lib/projects";
import { getProjectBom } from "@/lib/project-bom";
import { isInReview, logPhaseFor, publicStatus, type ProjectStatus } from "@/lib/status";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * getProject(), except that a shadow banned aircraft is only there for its owner
 * and staff. With an approved design it stays up by direct link, because Hack
 * Club's record of it links here.
 */
const findProject = cache(async (id: string) => {
  const detail = await getProject(id);
  if (!detail) return null;
  const user = await getCurrentUser();
  if (user && (user.id === detail.project.ownerId || isReviewer(user))) return detail;
  const designApproved = detail.reviews.some(
    (r) => r.result === "approved" && detail.submissions.find((s) => s.id === r.submissionId)?.kind === "design",
  );
  return !designApproved && (await isShadowBanned(detail.project.id)) ? null : detail;
});

/** Names the aircraft when its link is pasted in Slack and the like. */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  await connection();
  const detail = await findProject((await params).id);
  if (!detail) return { title: "Aircraft · Throttle" };
  const { project, owner } = detail;
  const title = `${project.title} · Throttle`;
  const description = project.pitch || `An aircraft by ${owner.name}, built with Throttle.`;
  const cover = project.status === "rejected" ? null : project.coverUrl;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: `/projects/${project.id}`,
      ...(cover ? { images: [{ url: cover, alt: project.title }] } : {}),
    },
    ...(cover ? { twitter: { card: "summary_large_image", title, description, images: [cover] } } : {}),
    // For sharing by link. Makers are teens, so keep their pages out of search.
    robots: { index: false },
  };
}

// Anyone can open this page, signed in or not. Visitors get the aircraft, its
// journal. Workspace() decides what else is shown and to whom.
export default function ProjectPage({ params, searchParams }: Props) {
  return (
    <div className="logbook">
      <Suspense fallback={<WorkspaceSkeleton />}>
        <Workspace params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div aria-hidden>
      <div className="mt-3 h-9 w-72 max-w-full rounded-lg bg-line" />
      <div className="mt-3 h-5 w-96 max-w-full rounded-lg bg-line/60" />
      <div className="mt-6 h-[92px] rounded-lg border border-line bg-white" />
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="h-96 rounded-lg border border-line bg-white lg:col-span-2" />
        <div className="h-64 rounded-lg border border-line bg-white" />
      </div>
    </div>
  );
}

async function Workspace({ params, searchParams }: Props) {
  await connection();
  const user = await getCurrentUser();
  const { id } = await params;
  const detail = await findProject(id);
  if (!detail) notFound();

  const { project, owner, submissions, reviews } = detail;
  const isPublic = !canViewPrivate(user, project);
  const isOwner = user?.id === project.ownerId;
  const entries = canViewLapses(user, project) ? detail.entries : withoutLapses(detail.entries);
  const query = await searchParams;
  if (project.id !== id) {
    // An old link with the long id. Send it to the numbered one, tab and all.
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      for (const v of [value ?? []].flat()) params.append(key, v);
    }
    redirect(`/projects/${project.id}${params.size ? `?${params}` : ""}`);
  }
  const tab = parseTab(query.tab, isPublic, isOwner);
  const editParam = Array.isArray(query.edit) ? query.edit[0] : query.edit;

  const connectResult = (value: unknown) => (value === "connected" || value === "failed" ? value : undefined);
  const lapseResult = connectResult(query.lapse);
  const hackatimeResult = connectResult(query.hackatime);

  // Newest first, so this is the latest one of each kind.
  const approved = (kind: "design" | "flight") =>
    reviews.find(
      (r) => r.result === "approved" && submissions.find((s) => s.id === r.submissionId)?.kind === kind,
    ) ?? null;
  const approvedDesign = approved("design");
  const approvedFlight = approved("flight");
  const [lapse, hackatime, like] = await Promise.all([
    user && isOwner ? lapseStatus(user.id) : ("off" as const),
    user && isOwner ? hackatimeStatus(user.id) : ("off" as const),
    getLikeState(project.id, user?.id ?? null),
  ]);

  const minutes = minutesByPhase(entries);
  const editable = user !== null && canEdit(user, project);
  const detailsEditable = user !== null && canEditDetails(user, project);
  const editingDetails = detailsEditable && editParam === "details";
  const showComposer = editable && !isInReview(project.status);
  const deletable = new Set(
    entries.filter((e) => user && canDeleteEntry(user, project, e)).map((e) => e.id),
  );
  const repoEditable =
    editable && (REPO_EDITABLE_STATUSES as readonly ProjectStatus[]).includes(project.status);
  const showRepo = project.repoUrl !== null || repoEditable;
  const openRepoForm = repoEditable && editParam === "repo";

  const rejected = project.status === "rejected";
  // Once a design is approved, Hack Club's record of it links to this journal,
  // so it stays up even if the build is rejected later.
  const journalPublic = !rejected || approvedDesign !== null;
  const shownStatus = isPublic ? publicStatus(project.status) : project.status;
  // Only ever read for the owner, so it's in nobody else's page.
  const bom = tab === "bom" && user && isOwner ? await getProjectBom(project.id, user) : null;
  const origin = appUrl();
  // Goes in a public repo, so no Lapses even though the owner sees them here.
  const journal =
    tab === "log" && isOwner && entries.length > 0
      ? journalMarkdown({
          title: project.title,
          projectUrl: `${origin}/projects/${project.id}`,
          origin,
          entries: withoutLapses(entries),
        })
      : null;

  return (
    <>
      {!isPublic && (
        <Link
          href="/hangar"
          className="text-sm text-hc-muted transition-colors hover:text-hc-dark"
        >
          ← Hangar
        </Link>
      )}
      <header className="mt-3">
        <ProjectTitle projectId={project.id} title={project.title} canRename={showComposer && !editingDetails} />
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-hc-dark/80">
          {isPublic && (
            <>
              <span>
                By{" "}
                {user ? (
                  <Link href={profileHref(owner.number)} className="text-hc-blue-dark hover:underline">
                    {owner.name}
                  </Link>
                ) : (
                  owner.name
                )}
              </span>
              <span aria-hidden className="text-hc-muted">
                ·
              </span>
            </>
          )}
          <span>{CATEGORY_LABEL[project.category]}</span>
          <span aria-hidden className="text-hc-muted">
            ·
          </span>
          <TierPill tier={project.tier} />
          {!(isPublic && rejected) && (
            <>
              <span aria-hidden className="text-hc-muted">
                ·
              </span>
              <StatusPill status={shownStatus} />
            </>
          )}
          {detailsEditable && !editingDetails && (
            <>
              <span aria-hidden className="text-hc-muted">
                ·
              </span>
              <Link
                href={`/projects/${project.id}?edit=details`}
                className="text-hc-blue-dark hover:underline"
              >
                Edit details
              </Link>
            </>
          )}
          {showRepo && (
            <>
              <span aria-hidden className="text-hc-muted">
                ·
              </span>
              {/* Remounts when a link adds ?edit=repo, so the form opens. */}
              <RepoLinkEditor
                key={openRepoForm ? "open" : "closed"}
                projectId={project.id}
                repoUrl={project.repoUrl}
                canEdit={repoEditable}
                defaultOpen={openRepoForm}
              />
            </>
          )}
          {like && <LikeButton projectId={project.id} title={project.title} signedIn={!!user} {...like} />}
        </div>
        {project.pitch && (
          <p className="mt-3 max-w-2xl text-hc-dark/80">{project.pitch}</p>
        )}
        {isOwner && (
          <HackatimeLinks
            projectId={project.id}
            status={hackatime}
            result={hackatimeResult}
            links={detail.hackatime}
            canEdit={showComposer}
          />
        )}
        {project.coverUrl && !(isPublic && rejected) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={project.coverUrl}
            alt={`Cover image of ${project.title}`}
            className="mt-4 aspect-video w-full max-w-2xl rounded-lg border border-line object-cover"
          />
        )}
        {isOwner && <ShareBar projectId={project.id} journalPublic={journalPublic} />}
      </header>

      {editingDetails && (
        <section className="mt-4 max-w-2xl rounded-lg border border-line bg-white p-5">
          <h2 className="mb-4 font-medium">Edit aircraft details</h2>
          <NewProjectForm project={{
            id: project.id, title: project.title, category: project.category, tier: project.tier, pitch: project.pitch,
            coverUrl: project.coverUrl,
          }} />
          {user && canDeleteProject(user, project, submissions.length) && (
            <DeleteProjectControl projectId={project.id} title={project.title} entries={entries.length}
              minutes={minutes.design + minutes.build} />
          )}
        </section>
      )}

      {!(isPublic && rejected) && (
        <div className="mt-6">
          <FlightStepper status={shownStatus} />
        </div>
      )}

      <div className={isPublic ? "mt-6" : "mt-6 grid items-start gap-6 lg:grid-cols-3"}>
        {!isPublic && <aside className="space-y-4 lg:sticky lg:top-6 lg:col-start-3 lg:row-start-1">
          <GrantReadout
            status={project.status}
            approvedDesign={approvedDesign}
            approvedFlight={approvedFlight}
            ownerId={project.ownerId}
            projectCreatedAt={project.createdAt}
            submittedAt={
              submissions.find((s) => s.kind === "flight" && s.status === "pending")?.createdAt ?? null
            }
          />
          <Suspense fallback={<NextStepSkeleton />}>
            <NextStep
              project={project}
              entries={entries}
              hackatimeMinutes={detail.hackatimeMinutes}
              submissions={submissions}
              reviews={reviews}
              canAct={editable}
            />
          </Suspense>
        </aside>}

        <div className="min-w-0 space-y-5 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          {isPublic ? (
            <h2 className="border-b border-line pb-2.5 font-mono text-sm">Journal</h2>
          ) : (
            <ProjectTabs projectId={project.id} active={tab} isOwner={isOwner} />
          )}

          {tab === "log" && (
            <>
              {showComposer && (
                <FlightLogComposer
                  projectId={project.id}
                  phase={logPhaseFor(project.status)}
                  lapse={lapse}
                  lapseResult={lapseResult}
                />
              )}
              {isPublic && (!journalPublic || entries.length === 0) ? (
                <div className="rounded-lg border border-line bg-white px-5 py-10 text-center text-sm text-hc-dark/80">
                  {journalPublic ? "Nothing logged yet." : "This journal isn't public."}
                </div>
              ) : (
                <>
                  {journal && (
                    <CopyForGitHub
                      key={journal}
                      text={journal}
                      file="JOURNAL.md"
                      label="Copy JOURNAL.md"
                      repoUrl={project.repoUrl}
                      note="Paste over what's in the file, then commit. Copy again after new entries."
                    />
                  )}
                  <FlightLogFeed entries={entries} deletable={deletable} lapse={lapse} />
                  <ScrollToEntry />
                </>
              )}
            </>
          )}

          {bom && (
            <BomEditor
              key={project.id}
              projectId={project.id}
              saved={bom}
              repoUrl={project.repoUrl}
              canEdit={editable}
            />
          )}

          {tab === "submissions" && (
            <SubmissionsList submissions={submissions} reviews={reviews} />
          )}
        </div>
      </div>
    </>
  );
}
