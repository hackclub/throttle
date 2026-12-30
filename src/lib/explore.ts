import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, ne, not, notInArray, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { isBannedSql, isShadowBannedSql } from "@/lib/db/bans";
import { displayNameSql } from "@/lib/db/names";
import { logEntries, projectLikes, projects, staffPicks, users } from "@/lib/db/schema";
import type { AircraftCategory } from "@/lib/categories";
import { minutesIn, stripLapseLinks, withoutLapses } from "@/lib/projects";
import { publicStatus } from "@/lib/status";

export const PROJECT_PAGE = 24;
export const JOURNAL_PAGE = 20;
export const MAX_SHOWN = 480;
const MAX_PICKS = 6;

export type ExploreSort = "updated" | "liked" | "hours";

/**
 * Which projects may appear anywhere on Explore: cards, picks, journals and likes.
 * Every query here has to go through this. A shadow banned project is only there
 * for its owner, so they can't tell.
 */
function visible(viewerId: string | null): SQL {
  return and(
    isNotNull(projects.coverUrl),
    ne(projects.status, "rejected"),
    not(isBannedSql(projects.ownerId)),
    or(not(isShadowBannedSql(projects.id)), viewerId ? eq(projects.ownerId, viewerId) : undefined),
    sql`exists (select 1 from ${logEntries} where ${logEntries.projectId} = ${projects.id})`,
  )!;
}

const likeCount = sql<number>`(select count(*) from ${projectLikes} where ${projectLikes.projectId} = ${projects.id})`
  .mapWith(Number);

const likedBy = (userId: string | null) =>
  userId
    ? sql<boolean>`exists (select 1 from ${projectLikes} where ${projectLikes.projectId} = ${projects.id} and ${projectLikes.userId} = ${userId})`
    : sql<boolean>`false`;

// Explicit columns only: nothing private about a maker may be selected.
const cardColumns = (viewerId: string | null) => ({
  id: projects.id,
  ownerId: projects.ownerId,
  title: projects.title,
  pitch: projects.pitch,
  category: projects.category,
  status: projects.status,
  coverUrl: projects.coverUrl,
  makerName: displayNameSql<string>(users),
  makerNumber: users.number,
  makerAvatar: users.avatarUrl,
  designMinutes: minutesIn("design"),
  buildMinutes: minutesIn("build"),
  likes: likeCount,
  liked: likedBy(viewerId),
});

const lastEntry = sql`max(${logEntries.createdAt})`;

async function selectCards(opts: {
  viewerId: string | null;
  where?: SQL;
  orderBy: SQL[];
  limit: number;
  picksOnly?: boolean;
}) {
  const db = await getDb();
  const query = db
    .select(cardColumns(opts.viewerId))
    .from(projects)
    .innerJoin(users, eq(projects.ownerId, users.id))
    .innerJoin(logEntries, eq(logEntries.projectId, projects.id))
    .$dynamic();
  if (opts.picksOnly) query.innerJoin(staffPicks, eq(staffPicks.projectId, projects.id));
  const rows = await query
    .where(and(visible(opts.viewerId), opts.where))
    .groupBy(projects.id, users.id, ...(opts.picksOnly ? [staffPicks.projectId] : []))
    .orderBy(...opts.orderBy)
    .limit(opts.limit);

  return rows.map(({ ownerId, status, title, pitch, designMinutes, buildMinutes, ...row }) => ({
    ...row,
    title: stripLapseLinks(title),
    pitch: stripLapseLinks(pitch),
    status: publicStatus(status),
    minutes: designMinutes + buildMinutes,
    own: ownerId === opts.viewerId,
  }));
}

export type ExploreCard = Awaited<ReturnType<typeof selectCards>>[number];

/** Newest pick first. */
export function listStaffPicks(viewerId: string | null): Promise<ExploreCard[]> {
  return selectCards({
    viewerId,
    picksOnly: true,
    orderBy: [desc(staffPicks.createdAt), desc(projects.id)],
    limit: MAX_PICKS,
  });
}

export async function listExploreProjects(opts: {
  viewerId: string | null;
  q: string;
  type: AircraftCategory | null;
  sort: ExploreSort;
  show: number;
  exclude: string[];
}): Promise<{ cards: ExploreCard[]; more: boolean }> {
  const pattern = `%${opts.q.replace(/[\\%_]/g, "\\$&")}%`;
  const first = {
    updated: [],
    liked: [desc(likeCount)],
    hours: [desc(sql`${minutesIn("design")} + ${minutesIn("build")}`)],
  }[opts.sort];
  const rows = await selectCards({
    viewerId: opts.viewerId,
    where: and(
      opts.q
        ? or(
            ilike(projects.title, pattern),
            ilike(projects.pitch, pattern),
            sql`${displayNameSql(users)} ilike ${pattern}`,
          )
        : undefined,
      opts.type ? eq(projects.category, opts.type) : undefined,
      opts.exclude.length ? notInArray(projects.id, opts.exclude) : undefined,
    ),
    orderBy: [...first, desc(lastEntry), desc(projects.id)],
    limit: opts.show + 1,
  });
  return { cards: rows.slice(0, opts.show), more: rows.length > opts.show };
}

/** Types that have at least one project to show. */
export async function listExploreTypes(viewerId: string | null): Promise<AircraftCategory[]> {
  const db = await getDb();
  const rows = await db
    .selectDistinct({ category: projects.category })
    .from(projects)
    .where(visible(viewerId))
    .orderBy(asc(projects.category));
  return rows.map((r) => r.category);
}

/** The newest journal entries from those projects. */
export async function listExploreJournals(show: number, viewerId: string | null) {
  const db = await getDb();
  const rows = await db
    .select({
      id: logEntries.id,
      body: logEntries.body,
      minutes: logEntries.minutes,
      phase: logEntries.phase,
      photos: logEntries.photos,
      createdAt: logEntries.createdAt,
      projectId: projects.id,
      projectTitle: projects.title,
      makerName: displayNameSql<string>(users),
      makerNumber: users.number,
      makerAvatar: users.avatarUrl,
    })
    .from(logEntries)
    .innerJoin(projects, eq(logEntries.projectId, projects.id))
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(visible(viewerId))
    .orderBy(desc(logEntries.createdAt), desc(logEntries.id))
    .limit(show + 1);
  const entries = withoutLapses(rows.slice(0, show).map((row) => ({ ...row, lapses: [] }))).map((e) => ({
    ...e,
    projectTitle: stripLapseLinks(e.projectTitle),
  }));
  // The clock is read here so rendering stays pure.
  return { entries, more: rows.length > show, now: new Date() };
}

/** For the like button on a project page. Null when the project isn't on Explore. */
export async function getLikeState(projectId: string, viewerId: string | null) {
  const db = await getDb();
  const [row] = await db
    .select({ ownerId: projects.ownerId, likes: likeCount, liked: likedBy(viewerId) })
    .from(projects)
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(and(eq(projects.id, projectId), visible(viewerId)));
  return row ? { likes: row.likes, liked: row.liked, own: row.ownerId === viewerId } : null;
}

/** Saves the wanted state, so sending it twice changes nothing. Ignores hidden projects and your own. */
export async function setLike(userId: string, projectId: string, liked: boolean): Promise<void> {
  const state = await getLikeState(projectId, userId);
  if (!state || state.own) return;
  const db = await getDb();
  if (liked) {
    await db.insert(projectLikes).values({ projectId, userId }).onConflictDoNothing();
  } else {
    await db.delete(projectLikes).where(and(eq(projectLikes.projectId, projectId), eq(projectLikes.userId, userId)));
  }
}

export async function isStaffPick(projectId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(staffPicks).where(eq(staffPicks.projectId, projectId));
  return row.n > 0;
}
