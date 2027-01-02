import "server-only";
import { cache } from "react";
import { asc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isBannedSql, isShadowBannedSql } from "@/lib/db/bans";
import { hackatimeMinutesSql } from "@/lib/db/hackatime";
import { displayNameSql } from "@/lib/db/names";
import {
  auditLog,
  fuelBonuses,
  logEntries,
  logEntryLapses,
  projects,
  resolutions,
  reviews,
  submissions,
  users,
} from "@/lib/db/schema";
import { entryDaySql } from "@/lib/maker-streak";
import { toTier } from "@/lib/tiers";
import type { Dataset } from "./types";

// Reads everything the analytics pages need in one go. Throttle is small enough
// that working it all out here is simpler than a query per number. No emails,
// legal names or what people wrote, apart from review feedback.

/** Pages check requireAdmin() before calling this. */
export const loadDataset = cache(async (): Promise<Dataset> => {
  const db = await getDb();
  const ms = (date: Date) => date.getTime();
  const number = (value: unknown) => (typeof value === "number" ? value : null);

  const [makers, projectRows, entries, submissionRows, reviewRows, events, resolutionRows] = await Promise.all([
    db
      .select({
        id: users.id,
        number: users.number,
        name: displayNameSql<string>(users),
        avatarUrl: users.avatarUrl,
        role: users.role,
        timeZone: users.timeZone,
        isNew: users.newToHackClub,
        banned: isBannedSql(users.id),
      })
      // isBannedSql needs a join, or its column names would be ambiguous.
      .from(users)
      .leftJoin(resolutions, eq(resolutions.userId, users.id)),
    db
      .select({
        id: projects.id,
        title: projects.title,
        status: projects.status,
        tier: projects.tier,
        ownerId: projects.ownerId,
        repoUrl: projects.repoUrl,
        hasCover: sql<boolean>`${projects.coverUrl} is not null`,
        createdAt: projects.createdAt,
        shadowBanned: isShadowBannedSql(projects.id),
        hackatimeDesign: hackatimeMinutesSql(projects.id, "design").mapWith(Number),
        hackatimeBuild: hackatimeMinutesSql(projects.id, "build").mapWith(Number),
      })
      .from(projects)
      .innerJoin(users, eq(projects.ownerId, users.id)),
    db
      .select({
        id: logEntries.id,
        projectId: logEntries.projectId,
        authorId: logEntries.authorId,
        minutes: logEntries.minutes,
        phase: logEntries.phase,
        createdAt: logEntries.createdAt,
        day: entryDaySql,
        words: sql<number>`coalesce(array_length(regexp_split_to_array(btrim(${logEntries.body}), '\\s+'), 1), 0)`.mapWith(Number),
        photos: sql<number>`jsonb_array_length(${logEntries.photos})`.mapWith(Number),
        lapses: sql<number>`count(${logEntryLapses.id})`.mapWith(Number),
      })
      .from(logEntries)
      .leftJoin(logEntryLapses, eq(logEntryLapses.entryId, logEntries.id))
      .groupBy(logEntries.id)
      .orderBy(asc(logEntries.createdAt), asc(logEntries.id)),
    db
      .select({
        id: submissions.id,
        projectId: submissions.projectId,
        kind: submissions.kind,
        status: submissions.status,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      // Taken back by the maker, so it never needed a review.
      .where(ne(submissions.status, "unshipped"))
      .orderBy(asc(submissions.createdAt), asc(submissions.id)),
    db
      .select({
        id: reviews.id,
        submissionId: reviews.submissionId,
        projectId: reviews.projectId,
        reviewerId: reviews.reviewerId,
        kind: submissions.kind,
        result: reviews.result,
        hoursSubmitted: reviews.hoursSubmitted,
        hoursOverride: reviews.hoursOverride,
        grantCents: reviews.grantCents,
        fuel: reviews.fuel,
        bonus: sql<number>`coalesce(sum(${fuelBonuses.fuel}), 0)`.mapWith(Number),
        feedback: reviews.feedback,
        hoursChangeReason: reviews.hoursChangeReason,
        submittedAt: submissions.createdAt,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
      .leftJoin(fuelBonuses, eq(fuelBonuses.reviewId, reviews.id))
      .groupBy(reviews.id, submissions.id)
      .orderBy(asc(reviews.createdAt), asc(reviews.id)),
    db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        projectId: sql<string>`case when ${auditLog.targetType} = 'project' then ${auditLog.targetId} else ${auditLog.meta}->>'projectId' end`,
        meta: auditLog.meta,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(inArray(auditLog.action, ["project.tier", "grant.sent"]))
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id)),
    db.select().from(resolutions),
  ]);

  return {
    now: Date.now(),
    makers,
    projects: projectRows.map((p) => ({ ...p, tier: toTier(p.tier), createdAt: ms(p.createdAt) })),
    entries: entries.map((e) => ({ ...e, createdAt: ms(e.createdAt) })),
    submissions: submissionRows.map((s) => ({ ...s, createdAt: ms(s.createdAt) })),
    reviews: reviewRows.map(({ hoursSubmitted, hoursOverride, bonus, ...r }) => ({
      ...r,
      claimed: hoursSubmitted,
      approved: r.result === "approved" ? (hoursOverride ?? hoursSubmitted) : 0,
      fuel: r.fuel + bonus,
      submittedAt: ms(r.submittedAt),
      createdAt: ms(r.createdAt),
    })),
    events: events.map(({ action, meta, createdAt, ...e }) => ({
      ...e,
      kind: action === "project.tier" ? ("tier" as const) : ("grant_sent" as const),
      createdAt: ms(createdAt),
      from: number(meta?.from),
      to: number(meta?.to),
    })),
    resolutions: resolutionRows.map((r) => ({
      userId: r.userId,
      goalDays: r.goalDays,
      startsOn: r.startsOn,
      kept: r.keptAt !== null,
    })),
  };
});

/** The start of what these entries say, by entry id. Only for the ones on screen. */
export async function loadPreviews(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const db = await getDb();
  const rows = await db
    .select({ id: logEntries.id, text: sql<string>`left(${logEntries.body}, 280)` })
    .from(logEntries)
    .where(inArray(logEntries.id, ids));
  return new Map(rows.map((r) => [r.id, r.text]));
}
