import "server-only";
import { and, eq, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { logEntries, projects, submissions, type LogEntry, type Project } from "@/lib/db/schema";
import { parseRepoUrl, type RepoRef } from "@/lib/github";
import { hackatimeIn, listHackatime, refreshHackatime, type HackatimeRow } from "@/lib/hackatime";
import { hackatimeMinutes } from "@/lib/hackatime-time";
import type { ProjectStatus } from "@/lib/status";

/** Statuses a maker can submit from: the first time, then after being sent back. */
export const SUBMIT_FROM: Record<"design" | "flight", readonly [ProjectStatus, ProjectStatus]> = {
  design: ["drafting", "design_returned"],
  flight: ["parts_funded", "flight_returned"],
};

export type OwnProject = { project: Project; entries: LogEntry[]; hackatime: HackatimeRow[] };

/**
 * The project and its entries, or null if it doesn't exist or isn't the user's.
 * Old long ids work too. Linked Hackatime time is brought up to date first.
 */
export async function loadOwnProject(projectId: string, userId: string): Promise<OwnProject | null> {
  if (!projectId) return null;
  const db = await getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(
      and(
        or(eq(projects.id, projectId), eq(projects.legacyId, projectId)),
        eq(projects.ownerId, userId),
      ),
    )
    .limit(1);
  if (!project) return null;
  const [entries, linked] = await Promise.all([
    db.select().from(logEntries).where(eq(logEntries.projectId, project.id)),
    listHackatime(project.id),
  ]);
  const hackatime = (await refreshHackatime(project, linked)) ? await listHackatime(project.id) : linked;
  return { project, entries, hackatime };
}

export async function hasPendingSubmission(projectId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(and(eq(submissions.projectId, projectId), eq(submissions.status, "pending")))
    .limit(1);
  return !!row;
}

/** Shown when someone tries to submit a project that has no GitHub repo. */
export const NO_REPO_MESSAGE = "Add your GitHub repo to the project before you submit.";

/** Where the maker adds or changes the description and cover image. */
export function detailsEditHref(projectId: string): string {
  return `/projects/${projectId}?edit=details`;
}

/** Where the maker adds or changes the repo link (the project page opens the form). */
export function repoEditHref(projectId: string): string {
  return `/projects/${projectId}?edit=repo#repo`;
}

export type DesignChecks = {
  /** False when the project has no repo link at all. */
  hasRepo: boolean;
  /** The parsed repo, or null when there's no link or it isn't a GitHub repo. */
  repo: RepoRef | null;
  hasDescription: boolean;
  hasCover: boolean;
  entryCount: number;
  minutes: number;
  ready: boolean;
};

/** Everything the Design Review checklist needs. */
export function designChecks(
  project: Pick<Project, "repoUrl" | "pitch" | "coverUrl">,
  entries: Pick<LogEntry, "phase" | "minutes">[],
  hackatime: HackatimeRow[],
): DesignChecks {
  const hasRepo = !!project.repoUrl;
  const repo = parseRepoUrl(project.repoUrl);
  const hasDescription = project.pitch.trim() !== "";
  const hasCover = project.coverUrl !== null;
  const design = entries.filter((e) => e.phase === "design");
  const minutes = design.reduce((sum, e) => sum + e.minutes, 0) + hackatimeMinutes(hackatimeIn(hackatime, "design"));
  return {
    hasRepo,
    repo,
    hasDescription,
    hasCover,
    entryCount: design.length,
    minutes,
    ready:
      hasRepo && repo !== null && hasDescription && hasCover && design.length > 0 && minutes > 0,
  };
}

export type FlightChecks = {
  /** False when the project has no repo link at all. */
  hasRepo: boolean;
  entryCount: number;
  minutes: number;
  ready: boolean;
};

export function flightChecks(
  project: Pick<Project, "repoUrl">,
  entries: Pick<LogEntry, "phase" | "minutes">[],
  hackatime: HackatimeRow[],
): FlightChecks {
  const hasRepo = !!project.repoUrl;
  const build = entries.filter((e) => e.phase === "build");
  const minutes = build.reduce((sum, e) => sum + e.minutes, 0) + hackatimeMinutes(hackatimeIn(hackatime, "build"));
  return {
    hasRepo,
    entryCount: build.length,
    minutes,
    ready: hasRepo && build.length > 0 && minutes > 0,
  };
}
