import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Checklist, type CheckItem } from "@/components/submit/Checklist";
import { DetailsHint, detailsChecklistItems } from "@/components/submit/DetailsChecklist";
import { DesignSubmitForm } from "@/components/submit/DesignSubmitForm";
import { IdvHint, idvChecklistItem } from "@/components/submit/IdvChecklist";
import { idvMessage, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import { detailsMessage, detailsStatus } from "@/lib/hca-details";
import {
  NO_REPO_MESSAGE,
  SUBMIT_FROM,
  designChecks,
  detailsEditHref,
  loadOwnProject,
  repoEditHref,
} from "@/lib/submissions";
import { bonusPercents } from "@/lib/streak-bonuses";
import { formatHoursExact, minutesToHours, toTier } from "@/lib/tiers";

export const metadata: Metadata = { title: "Design Review · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function DesignSubmitPage({ searchParams }: Props) {
  return (
    <div className="logbook mx-auto max-w-2xl">
      <Suspense fallback={<SubmitSkeleton />}>
        <DesignSubmit searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function SubmitSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-4 w-32 rounded bg-line" />
      <div className="mt-3 h-8 w-56 rounded-lg bg-line" />
      <div className="mt-6 h-44 rounded-lg border border-line bg-white" />
      <div className="mt-6 h-[640px] rounded-lg border border-line bg-white" />
    </div>
  );
}

async function DesignSubmit({ searchParams }: Props) {
  const user = await requireUser();
  const raw = (await searchParams).project;
  const projectId = Array.isArray(raw) ? raw[0] : raw;
  if (!projectId) redirect("/hangar");

  const own = await loadOwnProject(projectId, user.id);
  if (!own || !SUBMIT_FROM.design.includes(own.project.status)) {
    redirect(`/projects/${projectId}`);
  }
  const { project, entries, hackatime } = own;

  await connection();
  const checks = designChecks(project, entries, hackatime);
  const [idv, details, percents] = await Promise.all([
    refreshIdv(user),
    detailsStatus(user),
    bonusPercents(user.id, project.createdAt, new Date()),
  ]);
  const tier = toTier(project.tier);
  const hours = minutesToHours(checks.minutes);

  const editRepo = repoEditHref(project.id);
  const idvItem = idvChecklistItem(idv);
  const accountBlock = idvItem.ok ? detailsMessage(details) : idvMessage(idv.status, idv.fresh);
  const items: CheckItem[] = [
    idvItem,
    ...detailsChecklistItems(details),
    {
      ok: checks.hasRepo,
      label: "GitHub repo added",
      value: checks.hasRepo ? "added" : "not yet",
    },
    {
      ok: checks.repo !== null,
      label: "Repo link works",
      value: checks.repo
        ? `${checks.repo.owner}/${checks.repo.repo}`
        : checks.hasRepo
          ? "not a GitHub repo"
          : "no repo yet",
    },
    {
      ok: checks.hasDescription,
      label: "Description",
      value: checks.hasDescription ? "added" : "not yet",
    },
    {
      ok: checks.hasCover,
      label: "Cover image",
      value: checks.hasCover ? "added" : "not yet",
    },
    {
      ok: checks.entryCount > 0,
      label: "At least one design entry",
      value: `${checks.entryCount} logged`,
    },
    {
      ok: checks.minutes > 0,
      label: "Design hours",
      value: formatHoursExact(hours),
    },
  ];

  const checklistReason = !checks.hasRepo
    ? NO_REPO_MESSAGE
    : !checks.repo
      ? "Fix the repo link on your project first."
      : !checks.hasDescription
        ? "Add a description to your project first."
        : !checks.hasCover
          ? "Add a cover image to your project first."
          : checks.entryCount === 0 || checks.minutes === 0
            ? "Log at least one design entry first."
            : null;

  return (
    <>
      <Link
        href={`/projects/${project.id}`}
        className="text-sm text-hc-muted transition-colors hover:text-hc-dark"
      >
        ← {project.title}
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Design Review</h1>
      <p className="mt-1 text-hc-dark/70">
        Show a reviewer what you&apos;re planning to build. If they approve it, you get an HCB grant
        for your parts, and fuel for any design hours the grant doesn&apos;t use.
      </p>

      <h2 className="mt-8 mb-2 text-sm text-hc-muted">Checklist</h2>
      <Checklist items={items} />
      <IdvHint {...idv} />
      <DetailsHint status={details} />
      {(!checks.hasRepo || !checks.repo) && (
        <p className="mt-3 text-sm text-hc-dark/70">
          <Link href={editRepo} className="text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark">
            {checks.hasRepo ? "Fix your GitHub repo link" : "Add your GitHub repo"}
          </Link>{" "}
          on the project page, then come back here.
        </p>
      )}

      {(!checks.hasDescription || !checks.hasCover) && (
        <p className="mt-3 text-sm text-hc-dark/70">
          <Link
            href={detailsEditHref(project.id)}
            className="text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark"
          >
            {checks.hasCover ? "Add a description" : "Add a cover image"}
          </Link>{" "}
          on the project page, then come back here.
        </p>
      )}

      <div className="mt-8">
        <DesignSubmitForm
          projectId={project.id}
          defaultTier={tier}
          designMinutes={checks.minutes}
          percents={percents}
          blockedReason={accountBlock ?? checklistReason}
        />
      </div>
    </>
  );
}
