import "server-only";
import { eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { projectShadowBans, userBans } from "@/lib/db/schema";

/** Whether the person with this id is banned. Only for queries that join something. */
export function isBannedSql(userId: SQLWrapper): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${userBans} where ${userBans.userId} = ${userId})`;
}

export async function isBanned(userId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ userId: userBans.userId }).from(userBans).where(eq(userBans.userId, userId)).limit(1);
  return !!row;
}

/** Whether the project with this id is shadow banned. Only for queries that join something or filter on it. */
export function isShadowBannedSql(projectId: SQLWrapper): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${projectShadowBans} where ${projectShadowBans.projectId} = ${projectId})`;
}

export async function isShadowBanned(projectId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ projectId: projectShadowBans.projectId })
    .from(projectShadowBans)
    .where(eq(projectShadowBans.projectId, projectId))
    .limit(1);
  return !!row;
}
