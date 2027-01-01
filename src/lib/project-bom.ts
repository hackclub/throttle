import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { projectBoms, projects, type User } from "@/lib/db/schema";
import type { BomRow } from "@/lib/bom";

/** A maker's saved parts list. It's private to them, so anyone else gets an empty one. */
export async function getProjectBom(projectId: string, viewer: Pick<User, "id">): Promise<BomRow[]> {
  const db = await getDb();
  const [row] = await db
    .select({ rows: projectBoms.rows })
    .from(projectBoms)
    .innerJoin(projects, eq(projectBoms.projectId, projects.id))
    .where(and(eq(projectBoms.projectId, projectId), eq(projects.ownerId, viewer.id)));
  return row?.rows ?? [];
}
