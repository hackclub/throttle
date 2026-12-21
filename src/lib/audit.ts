import "server-only";
import { getDb, type Db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";

export async function logAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  meta?: Record<string, unknown>,
  transaction?: Db,
): Promise<void> {
  const db = transaction ?? await getDb();
  await db.insert(auditLog).values({ actorId, action, targetType, targetId, meta });
}
