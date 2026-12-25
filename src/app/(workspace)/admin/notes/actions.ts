"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { projects, staffNotes, users } from "@/lib/db/schema";
import { MAX_NOTE_CHARS, type AdminFormState } from "../form-state";

export async function addNote(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "") || null;
  const projectId = String(formData.get("projectId") ?? "") || null;
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > MAX_NOTE_CHARS) {
    return { error: `Keep it under ${MAX_NOTE_CHARS.toLocaleString("en-US")} characters.` };
  }
  if ((userId === null) === (projectId === null)) return { error: "That didn't work. Refresh and try again." };

  const db = await getDb();
  const [target] = userId
    ? await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1)
    : await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId!)).limit(1);
  if (!target) return { error: "That doesn't exist anymore." };

  const [note] = await db
    .insert(staffNotes)
    .values({ userId, projectId, authorId: admin.id, body })
    .returning({ id: staffNotes.id });
  await logAudit(admin.id, "note.create", userId ? "user" : "project", target.id, { noteId: note.id });
  revalidatePath("/admin", "layout");
  return { savedId: note.id };
}

export async function deleteNote(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const [note] = await db
    .delete(staffNotes)
    .where(eq(staffNotes.id, String(formData.get("noteId") ?? "")))
    .returning();
  if (note) {
    await logAudit(admin.id, "note.delete", note.userId ? "user" : "project", (note.userId ?? note.projectId)!, {
      noteId: note.id,
      authorId: note.authorId,
    });
  }
  revalidatePath("/admin", "layout");
}
