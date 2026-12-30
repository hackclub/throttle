import "server-only";
import { DETAILS_EDITABLE_STATUSES } from "@/app/(workspace)/projects/form-state";
import { cache } from "react";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { hackatimeMinutesSql } from "@/lib/db/hackatime";
import { displayNameSql } from "@/lib/db/names";
import {
  logEntries,
  logEntryLapses,
  projects,
  reviews,
  submissions,
  users,
  type LogEntry,
  type Project,
  type Review,
  type Submission,
  type User,
} from "@/lib/db/schema";
import { canUnlink, hackatimeIn, listHackatime, type HackatimeRow } from "@/lib/hackatime";
import { hackatimeMinutes, type HackatimeLink, type HackatimeTime } from "@/lib/hackatime-time";
import type { EntryWithLapses, LapseInfo } from "@/lib/lapse-time";
import { OPEN_STATUSES, isClosed, isInReview } from "@/lib/status";

export type ProjectSummary = Project & { designMinutes: number; buildMinutes: number };

/** `name` is the owner's display name, not their legal name. */
export type ProjectOwner = Pick<User, "id" | "number" | "name" | "avatarUrl">;

/** A review without what's internal to reviewers, safe to render to the maker. */
export type PublicReview = Omit<
  Review,
  "justification" | "technicalFeatures" | "hoursChangeReason" | "commits" | "proof"
>;

export type ProjectDetail = {
  project: Project;
  owner: ProjectOwner;
  /** Newest first. */
  entries: EntryWithLapses[];
  /** Linked Hackatime projects, without how much was AI coding. That's only for reviewers. */
  hackatime: HackatimeLink[];
  /** Minutes from those that count for each review. */
  hackatimeMinutes: { design: number; build: number };
  /** Newest first. */
  submissions: Submission[];
  /** Newest first. */
  reviews: PublicReview[];
};

const publicReviewColumns = {
  id: reviews.id,
  submissionId: reviews.submissionId,
  projectId: reviews.projectId,
  reviewerId: reviews.reviewerId,
  result: reviews.result,
  hoursSubmitted: reviews.hoursSubmitted,
  hoursOverride: reviews.hoursOverride,
  tier: reviews.tier,
  tierOverride: reviews.tierOverride,
  grantCents: reviews.grantCents,
  unusedHours: reviews.unusedHours,
  fuel: reviews.fuel,
  feedback: reviews.feedback,
  createdAt: reviews.createdAt,
};

/** Journal plus Hackatime minutes in one phase. For queries grouped by project with log_entries joined. */
export const minutesIn = (phase: LogEntry["phase"]) =>
  sql<number>`coalesce(sum(${logEntries.minutes}) filter (where ${logEntries.phase} = ${phase}), 0)
    + ${hackatimeMinutesSql(projects.id, phase)}`.mapWith(Number);

/** The user's aircraft, most recently touched first, with journal and Hackatime minutes per phase. */
export async function listProjectsForUser(userId: string): Promise<ProjectSummary[]> {
  const db = await getDb();
  const rows = await db
    .select({
      project: projects,
      designMinutes: minutesIn("design"),
      buildMinutes: minutesIn("build"),
    })
    .from(projects)
    .leftJoin(logEntries, eq(logEntries.projectId, projects.id))
    .where(eq(projects.ownerId, userId))
    .groupBy(projects.id)
    .orderBy(desc(projects.updatedAt));

  return rows.map((r) => ({
    ...r.project,
    designMinutes: r.designMinutes,
    buildMinutes: r.buildMinutes,
  }));
}

/** Sum of grants from approved Design Reviews across the user's aircraft, in cents. */
export async function approvedGrantCentsForUser(userId: string): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${reviews.grantCents}), 0)`.mapWith(Number),
    })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .where(
      and(
        eq(projects.ownerId, userId),
        eq(reviews.result, "approved"),
        eq(submissions.kind, "design"),
      ),
    );
  return row?.total ?? 0;
}

export type ReturnedItem = {
  projectId: string;
  title: string;
  kind: Submission["kind"];
  /** What the reviewer told the maker. Never the internal justification. */
  feedback: string | null;
  returnedAt: Date;
};

/** The user's aircraft currently sent back for changes, with the latest feedback for each. */
export async function listReturnedForUser(userId: string): Promise<ReturnedItem[]> {
  const db = await getDb();
  const rows = await db
    .select({
      projectId: projects.id,
      title: projects.title,
      status: projects.status,
      kind: submissions.kind,
      feedback: reviews.feedback,
      returnedAt: reviews.createdAt,
    })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .where(
      and(
        eq(projects.ownerId, userId),
        eq(reviews.result, "returned"),
        inArray(projects.status, ["design_returned", "flight_returned"]),
      ),
    )
    .orderBy(desc(reviews.createdAt));

  const seen = new Set<string>();
  const items: ReturnedItem[] = [];
  for (const r of rows) {
    // Only the review that put the project in its current returned state.
    const matches = r.status === (r.kind === "design" ? "design_returned" : "flight_returned");
    if (!matches || seen.has(r.projectId)) continue;
    seen.add(r.projectId);
    items.push({
      projectId: r.projectId,
      title: r.title,
      kind: r.kind,
      feedback: r.feedback,
      returnedAt: r.returnedAt,
    });
  }
  return items;
}

export type LoggedDay = {
  /** UTC day, YYYY-MM-DD. */
  day: string;
  minutes: number;
  entries: number;
};

/**
 * Minutes the user logged per UTC day over the last 182 days (26 weeks). Pass
 * project ids to count only those.
 */
export async function loggedDaysForUser(userId: string, projectIds?: string[]): Promise<LoggedDay[]> {
  if (projectIds?.length === 0) return [];
  const db = await getDb();
  const day = sql<string>`to_char(date_trunc('day', ${logEntries.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  return db
    .select({
      day,
      minutes: sql<number>`sum(${logEntries.minutes})`.mapWith(Number),
      entries: sql<number>`count(*)`.mapWith(Number),
    })
    .from(logEntries)
    .where(
      and(
        eq(logEntries.authorId, userId),
        sql`${logEntries.createdAt} > now() - interval '182 days'`,
        projectIds ? inArray(logEntries.projectId, projectIds) : undefined,
      ),
    )
    .groupBy(day)
    .orderBy(day);
}

/** A project's journal, newest first, with the Lapses on each entry. */
export async function listEntries(projectId: string): Promise<EntryWithLapses[]> {
  const db = await getDb();
  const [entries, lapses] = await Promise.all([
    db
      .select()
      .from(logEntries)
      .where(eq(logEntries.projectId, projectId))
      .orderBy(desc(logEntries.createdAt)),
    db
      .select({ lapse: logEntryLapses })
      .from(logEntryLapses)
      .innerJoin(logEntries, eq(logEntryLapses.entryId, logEntries.id))
      .where(eq(logEntries.projectId, projectId))
      .orderBy(logEntryLapses.recordedAt),
  ]);
  const byEntry = new Map<string, LapseInfo[]>();
  for (const { lapse: { entryId, ...lapse } } of lapses) {
    byEntry.set(entryId, [...(byEntry.get(entryId) ?? []), lapse]);
  }
  return entries.map((e) => ({
    ...e,
    lapses: byEntry.get(e.id) ?? [],
  }));
}

/**
 * Everything the project workspace needs. Deduplicated per request. Also finds
 * a project by its old long id, so check project.id if the URL matters.
 */
export const getProject = cache(async (idOrLegacyId: string): Promise<ProjectDetail | null> => {
  const db = await getDb();
  const [head] = await db
    .select({
      project: projects,
      // Display name only; project pages never show the legal name.
      owner: { id: users.id, number: users.number, name: displayNameSql<string>(users), avatarUrl: users.avatarUrl },
    })
    .from(projects)
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(or(eq(projects.id, idOrLegacyId), eq(projects.legacyId, idOrLegacyId)))
    .limit(1);
  if (!head) return null;
  const { id } = head.project;

  const [entryRows, hackatime, submissionRows, reviewRows] = await Promise.all([
    listEntries(id),
    listHackatime(id),
    db
      .select()
      .from(submissions)
      .where(eq(submissions.projectId, id))
      .orderBy(desc(submissions.createdAt)),
    db
      .select(publicReviewColumns)
      .from(reviews)
      .where(eq(reviews.projectId, id))
      .orderBy(desc(reviews.createdAt)),
  ]);

  return {
    project: head.project,
    owner: head.owner,
    entries: entryRows,
    hackatime: hackatime.map((row) => ({
      name: row.name,
      seconds: row.designSeconds + row.buildSeconds,
      removable: canUnlink(row, head.project.status),
    })),
    hackatimeMinutes: {
      design: hackatimeMinutes(hackatimeIn(hackatime, "design")),
      build: hackatimeMinutes(hackatimeIn(hackatime, "build")),
    },
    submissions: submissionRows,
    reviews: reviewRows,
  };
});

/** Most recent approved review of the given kind, or null. */
export async function latestApprovedReview(
  projectId: string,
  kind: Submission["kind"],
): Promise<PublicReview | null> {
  const db = await getDb();
  const [row] = await db
    .select(publicReviewColumns)
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .where(
      and(
        eq(reviews.projectId, projectId),
        eq(submissions.kind, kind),
        eq(reviews.result, "approved"),
      ),
    )
    .orderBy(desc(reviews.createdAt))
    .limit(1);
  return row ?? null;
}

type Viewer = Pick<User, "id" | "role">;

/**
 * The private parts of a project page: submissions, review feedback, grant and
 * next steps. Everyone else, signed in or not, gets the public version.
 */
export function canViewPrivate(user: Viewer | null, project: Pick<Project, "ownerId">): boolean {
  return user !== null && (user.id === project.ownerId || user.role === "admin");
}

/** Lapses are often unlisted, so only the owner, reviewers and admins see them. */
export function canViewLapses(user: Viewer | null, project: Pick<Project, "ownerId">): boolean {
  return canViewPrivate(user, project) || user?.role === "reviewer";
}

const LAPSE_LINK = String.raw`(?:https?:\/\/)?(?:[\w-]+\.)*lapse[\w-]*\.hackclub(?:-assets)?\.com[^\s)<>\]]*`;
const MARKDOWN_LAPSE_LINK = new RegExp(String.raw`\[([^\]]*)\]\(\s*<?${LAPSE_LINK}[^)]*\)`, "gi");
const BARE_LAPSE_LINK = new RegExp(LAPSE_LINK, "gi");

/** Entries with their Lapses taken out, including Lapse links pasted into the notes. */
export function withoutLapses<E extends Pick<EntryWithLapses, "body" | "lapses">>(entries: E[]): E[] {
  return entries.map((e) => ({ ...e, lapses: [], body: stripLapseLinks(e.body) }));
}

export function stripLapseLinks(text: string): string {
  return text.replace(MARKDOWN_LAPSE_LINK, "$1").replace(BARE_LAPSE_LINK, "(private Lapse)");
}

export function canEdit(user: Viewer, project: Pick<Project, "ownerId" | "status">): boolean {
  return user.id === project.ownerId && !isClosed(project.status);
}

/** Owners can remove an entry while its phase is still open and nothing is in review. */
export function canDeleteEntry(
  user: Viewer,
  project: Pick<Project, "ownerId" | "status">,
  entry: Pick<LogEntry, "phase">,
): boolean {
  return (
    canEdit(user, project) &&
    !isInReview(project.status) &&
    OPEN_STATUSES[entry.phase].includes(project.status)
  );
}

export const canEditEntry = canDeleteEntry;

export function canEditDetails(user: Viewer, project: Pick<Project, "ownerId" | "status">): boolean {
  return user.id === project.ownerId && DETAILS_EDITABLE_STATUSES.some((s) => s === project.status);
}

export function canDeleteProject(
  user: Viewer,
  project: Pick<Project, "ownerId" | "status">,
  submissionCount: number,
): boolean {
  return user.id === project.ownerId && project.status === "drafting" && submissionCount === 0;
}

export function minutesByPhase(entries: Pick<LogEntry, "phase" | "minutes">[]): {
  design: number;
  build: number;
} {
  const totals = { design: 0, build: 0 };
  for (const e of entries) totals[e.phase] += e.minutes;
  return totals;
}

/**
 * What a submission can claim: entries of the matching phase (design for
 * Design Review, build for Build Review) logged before it was created. A
 * phase closes once its review is approved, so nothing is counted twice.
 */
export function reviewableEntries<E extends Pick<LogEntry, "phase" | "createdAt">>(
  entries: E[],
  submission: Pick<Submission, "kind" | "createdAt">,
): E[] {
  const phase: LogEntry["phase"] = submission.kind === "design" ? "design" : "build";
  return entries.filter((e) => e.phase === phase && e.createdAt < submission.createdAt);
}

/** Those entries plus the linked Hackatime time, which stops moving once it's submitted. */
export function reviewableMinutes(
  entries: Pick<LogEntry, "phase" | "minutes" | "createdAt">[],
  hackatime: HackatimeRow[],
  submission: Pick<Submission, "kind" | "createdAt">,
): number {
  return (
    reviewableEntries(entries, submission).reduce((sum, e) => sum + e.minutes, 0) +
    hackatimeMinutes(reviewableHackatime(hackatime, submission))
  );
}

export function reviewableHackatime(rows: HackatimeRow[], submission: Pick<Submission, "kind">): HackatimeTime[] {
  return hackatimeIn(rows, submission.kind === "design" ? "design" : "build");
}

/** Hours a review settled on (the reviewer's override wins). */
export function reviewedHours(review: Pick<Review, "hoursSubmitted" | "hoursOverride">): number {
  return review.hoursOverride ?? review.hoursSubmitted;
}

/** Tier a review settled on (the reviewer's override wins). */
export function reviewedTier(review: Pick<Review, "tier" | "tierOverride">): number {
  return review.tierOverride ?? review.tier;
}
