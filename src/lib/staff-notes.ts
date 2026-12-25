import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import { staffNotes, users } from "@/lib/db/schema";

export type NoteTarget = { userId: string } | { projectId: string };

export type StaffNote = { id: string; body: string; authorName: string; createdAt: Date };

/** Admin only. Newest first. */
export async function listNotes(target: NoteTarget): Promise<StaffNote[]> {
  const db = await getDb();
  return db
    .select({
      id: staffNotes.id,
      body: staffNotes.body,
      authorName: displayNameSql<string>(users),
      createdAt: staffNotes.createdAt,
    })
    .from(staffNotes)
    .innerJoin(users, eq(staffNotes.authorId, users.id))
    .where(
      "userId" in target ? eq(staffNotes.userId, target.userId) : eq(staffNotes.projectId, target.projectId),
    )
    .orderBy(desc(staffNotes.createdAt));
}
