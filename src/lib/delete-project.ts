import "server-only";
import { count, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  airtableRecords,
  deletedProjects,
  logEntries,
  logEntryLapses,
  projectBoms,
  projectHackatime,
  projectLikes,
  projectShadowBans,
  projects,
  reviews,
  staffNotes,
  staffPicks,
  submissions,
  type DeletedSnapshot,
} from "@/lib/db/schema";
import { hackatimeIn } from "@/lib/hackatime";
import { hackatimeMinutes } from "@/lib/hackatime-time";

/**
 * Deletes a project for real and keeps a copy of it for admins, so nothing else
 * has to know about deleted ones and its Lapses and Hackatime projects are free
 * to use again. Call it inside a transaction. `refuse` runs once the project is
 * locked, and what it returns stops the delete. Null when there's no project.
 */
export async function deleteProjectKeepingCopy(
  tx: Db,
  projectId: string,
  opts: {
    deletedById: string;
    reason: string | null;
    refuse: (copy: DeletedSnapshot, inAirtable: boolean) => string | undefined;
  },
): Promise<{ error: string } | { copy: DeletedSnapshot } | null> {
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).for("update");
  if (!project) return null;

  const entries = await tx.select().from(logEntries)
    .where(eq(logEntries.projectId, projectId)).orderBy(desc(logEntries.createdAt));
  const lapses = await tx.select().from(logEntryLapses)
    .where(inArray(logEntryLapses.entryId, entries.map((e) => e.id))).orderBy(logEntryLapses.recordedAt);
  const hackatime = await tx.select().from(projectHackatime).where(eq(projectHackatime.projectId, projectId));
  const submitted = await tx.select().from(submissions)
    .where(eq(submissions.projectId, projectId)).orderBy(desc(submissions.createdAt));
  const reviewed = await tx.select().from(reviews)
    .where(eq(reviews.projectId, projectId)).orderBy(desc(reviews.createdAt));
  const notes = await tx.select().from(staffNotes)
    .where(eq(staffNotes.projectId, projectId)).orderBy(desc(staffNotes.createdAt));
  const [likes] = await tx.select({ n: count() }).from(projectLikes).where(eq(projectLikes.projectId, projectId));
  const [staffPick] = await tx.select().from(staffPicks).where(eq(staffPicks.projectId, projectId));
  const [shadowBan] = await tx.select().from(projectShadowBans).where(eq(projectShadowBans.projectId, projectId));
  const [bom] = await tx.select().from(projectBoms).where(eq(projectBoms.projectId, projectId));
  const inAirtable = await tx.select({ id: airtableRecords.reviewId }).from(airtableRecords)
    .where(inArray(airtableRecords.reviewId, reviewed.map((r) => r.id))).limit(1);

  // Through JSON and back, so the copy has the same shape now as when it's read later.
  const copy = JSON.parse(JSON.stringify({
    project,
    entries: entries.map((e) => ({ ...e, lapses: lapses.filter((l) => l.entryId === e.id) })),
    hackatime,
    submissions: submitted,
    reviews: reviewed,
    notes,
    likes: likes.n,
    staffPick: staffPick ?? null,
    shadowBan: shadowBan ?? null,
    bom,
  })) as DeletedSnapshot;

  const error = opts.refuse(copy, inAirtable.length > 0);
  if (error) return { error };

  const minutes =
    entries.reduce((sum, e) => sum + e.minutes, 0) +
    hackatimeMinutes(hackatimeIn(hackatime, "design")) +
    hackatimeMinutes(hackatimeIn(hackatime, "build"));
  await tx.insert(deletedProjects).values({
    projectId,
    ownerId: project.ownerId,
    title: project.title,
    category: project.category,
    tier: project.tier,
    status: project.status,
    minutes,
    reason: opts.reason,
    deletedById: opts.deletedById,
    snapshot: copy,
  });
  // Reviews don't go with the project by themselves. Everything else does.
  await tx.delete(reviews).where(eq(reviews.projectId, projectId));
  await tx.delete(projects).where(eq(projects.id, projectId));
  return { copy };
}
