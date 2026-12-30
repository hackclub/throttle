import "server-only";
import { cache } from "react";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { refreshSlackProfile } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import { logEntries, projectShadowBans, projects, users, type User } from "@/lib/db/schema";
import type { ProjectSummary } from "@/lib/projects";

/** Everything a profile may show about someone. Never their legal name or email. */
export type Profile = Pick<
  User,
  "id" | "number" | "nameIsCustom" | "avatarUrl" | "bio" | "role" | "slackId" | "createdAt"
> & {
  /** Display name. */
  name: string;
};

export function profileHref(number: number): string {
  return `/profile/${number}`;
}

/** Takes the number straight from the URL. Null when nobody has it. */
export const getProfile = cache(async (number: string): Promise<Profile | null> => {
  if (!/^[1-9]\d{0,8}$/.test(number)) return null;
  const db = await getDb();
  const [profile] = await db
    .select({
      id: users.id,
      number: users.number,
      name: displayNameSql<string>(users),
      nameIsCustom: users.nameIsCustom,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      role: users.role,
      slackId: users.slackId,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.number, Number(number)))
    .limit(1);
  return profile ?? null;
});

/** Other people don't see empty drafts, or that something was rejected. */
export function onPublicProfile(project: Pick<ProjectSummary, "status" | "designMinutes" | "buildMinutes">): boolean {
  return project.status !== "rejected" && project.designMinutes + project.buildMinutes > 0;
}

/** The person's shadow banned aircraft, which only they and admins get to see on their profile. */
export async function shadowBannedIds(userId: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .innerJoin(projectShadowBans, eq(projectShadowBans.projectId, projects.id))
    .where(eq(projects.ownerId, userId));
  return new Set(rows.map((r) => r.id));
}

/** Gets the person's latest Slack name and picture, so they're right even if they haven't been back. */
export async function refreshProfile(userId: string): Promise<void> {
  const db = await getDb();
  const [user] = await db
    .select({ id: users.id, hcaId: users.hcaId, slackId: users.slackId, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (user) await refreshSlackProfile(user);
}

export type JournalPhoto = { url: string; projectId: string; title: string };

/** Newest journal photos from these projects. HEIC is left out, since most browsers can't show it. */
export async function recentPhotos(projectIds: string[], limit: number): Promise<JournalPhoto[]> {
  if (projectIds.length === 0) return [];
  const db = await getDb();
  const rows = await db
    .select({ photos: logEntries.photos, projectId: projects.id, title: projects.title })
    .from(logEntries)
    .innerJoin(projects, eq(logEntries.projectId, projects.id))
    .where(and(inArray(logEntries.projectId, projectIds), sql`jsonb_array_length(${logEntries.photos}) > 0`))
    .orderBy(desc(logEntries.createdAt))
    // Some entries may only have HEIC photos.
    .limit(limit * 2);
  return rows
    .flatMap(({ photos, ...project }) => photos.map((url) => ({ url, ...project })))
    .filter((p) => !p.url.endsWith(".heic"))
    .slice(0, limit);
}
