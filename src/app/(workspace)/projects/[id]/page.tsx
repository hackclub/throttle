import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BomPanel, BomSkeleton } from "@/components/project/BomPanel";
import { DeleteProjectControl } from "@/components/project/DeleteProjectControl";
import { NewProjectForm } from "@/components/project/NewProjectForm";
import { FlightLogComposer } from "@/components/project/FlightLogComposer";
import { FlightLogFeed } from "@/components/project/FlightLogFeed";
import { FlightStepper } from "@/components/project/FlightStepper";
import { GrantReadout } from "@/components/project/GrantReadout";
import { NextStep, NextStepSkeleton } from "@/components/project/NextStep";
import { ProjectTabs, parseTab } from "@/components/project/ProjectTabs";
import { SubmissionsList } from "@/components/project/SubmissionsList";
import { RepoLinkEditor } from "@/components/project/RepoLinkEditor";
import { REPO_EDITABLE_STATUSES } from "@/app/(workspace)/projects/form-state";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { requireUser } from "@/lib/auth/session";
import { CATEGORY_LABEL } from "@/lib/categories";
import { repoEditHref } from "@/lib/submissions";
import { lapseStatus } from "@/lib/lapse";
import {
  canDeleteEntry,
  canDeleteProject,
  canEditDetails,
  canEdit,
  canView,
  getProject,
  latestApprovedReview,
  minutesByPhase,
} from "@/lib/projects";
import { isInReview, logPhaseFor, type ProjectStatus } from "@/lib/status";

export const metadata: Metadata = { title: "Aircraft · Throttle" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The back link prerenders into the shell; everything that needs the session,
// params or searchParams streams in behind the boundary.
export default function ProjectPage({ params, searchParams }: Props) {
  return (
    <div className="logbook">
      <Link
        href="/hangar"
        className="text-sm text-hc-muted transition-colors hover:text-hc-dark"
      >
        ← Hangar
      </Link>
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
  const user = await requireUser();
  const { id } = await params;
  const detail = await getProject(id);
  if (!detail || !canView(user, detail.project)) notFound();

  const { project, entries, submissions, reviews } = detail;
  const query = await searchParams;
  if (project.id !== id) {
    // An old link with the long id. Send it to the numbered one, tab and all.
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      for (const v of [value ?? []].flat()) params.append(key, v);
    }
    redirect(`/projects/${project.id}${params.size ? `?${params}` : ""}`);
  }
  const tab = parseTab(query.tab);
  const editParam = Array.isArray(query.edit) ? query.edit[0] : query.edit;

  const lapseResult = query.lapse === "connected" || query.lapse === "failed" ? query.lapse : undefined;

  const [approvedDesign, approvedFlight, lapse] = await Promise.all([
    latestApprovedReview(project.id, "design"),
    latestApprovedReview(project.id, "flight"),
    lapseStatus(user.id),
  ]);

  const minutes = minutesByPhase(entries);
  const editable = canEdit(user, project);
  const detailsEditable = canEditDetails(user, project);
  const editingDetails = detailsEditable && editParam === "details";
  const showComposer = editable && !isInReview(project.status);
  const deletable = new Set(
    entries.filter((e) => canDeleteEntry(user, project, e)).map((e) => e.id),
  );
  const repoEditable =
    editable && (REPO_EDITABLE_STATUSES as readonly ProjectStatus[]).includes(project.status);
  const showRepo = project.repoUrl !== null || repoEditable;
  const openRepoForm = repoEditable && editParam === "repo";

  return (
    <>
      <header className="mt-3">
        <h1 className="text-3xl font-bold tracking-tight break-words">{project.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-hc-dark/80">
          <span>{CATEGORY_LABEL[project.category]}</span>
          <span aria-hidden className="text-hc-muted">
            ·
          </span>
          <TierPill tier={project.tier} />
          <span aria-hidden className="text-hc-muted">
            ·
          </span>
          <StatusPill status={project.status} />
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
        </div>
        {project.pitch && (
          <p className="mt-3 max-w-2xl text-hc-dark/80">{project.pitch}</p>
        )}
      </header>

      {editingDetails && (
        <section className="mt-4 max-w-2xl rounded-lg border border-line bg-white p-5">
          <h2 className="mb-4 font-medium">Edit aircraft details</h2>
          <NewProjectForm project={{
            id: project.id, title: project.title, category: project.category, tier: project.tier, pitch: project.pitch,
          }} />
          {canDeleteProject(user, project, submissions.length) && (
            <DeleteProjectControl projectId={project.id} title={project.title} entries={entries.length}
              minutes={minutes.design + minutes.build} />
          )}
        </section>
      )}

      <div className="mt-6">
        <FlightStepper status={project.status} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <aside className="space-y-4 lg:sticky lg:top-6 lg:col-start-3 lg:row-start-1">
          <GrantReadout
            project={project}
            designMinutes={minutes.design}
            buildMinutes={minutes.build}
            approvedDesign={approvedDesign}
            approvedFlight={approvedFlight}
          />
          <Suspense fallback={<NextStepSkeleton />}>
            <NextStep
              project={project}
              entries={entries}
              submissions={submissions}
              reviews={reviews}
              canAct={editable}
            />
          </Suspense>
        </aside>

        <div className="min-w-0 space-y-5 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          <ProjectTabs projectId={project.id} active={tab} />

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
              <FlightLogFeed entries={entries} deletable={deletable} lapse={lapse} />
            </>
          )}

          {tab === "bom" && (
            <Suspense fallback={<BomSkeleton />}>
              <BomPanel
                repoUrl={project.repoUrl}
                editRepoHref={repoEditable ? repoEditHref(project.id, "bom") : null}
              />
            </Suspense>
          )}

          {tab === "submissions" && (
            <SubmissionsList submissions={submissions} reviews={reviews} />
          )}
        </div>
      </div>
    </>
  );
}
