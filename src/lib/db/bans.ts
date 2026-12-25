import "server-only";
import { eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { userBans } from "@/lib/db/schema";

/** Whether the person with this id is banned. Only for queries that join something. */
export function isBannedSql(userId: SQLWrapper): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${userBans} where ${userBans.userId} = ${userId})`;
}

export async function isBanned(userId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ userId: userBans.userId }).from(userBans).where(eq(userBans.userId, userId)).limit(1);
  return !!row;
}
