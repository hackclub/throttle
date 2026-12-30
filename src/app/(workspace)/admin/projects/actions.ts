"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { projectShadowBans, projects, staffPicks, users } from "@/lib/db/schema";
import { deleteProjectKeepingCopy } from "@/lib/delete-project";
import { getLikeState } from "@/lib/explore";
import { profileHref } from "@/lib/profiles";
import { isTier } from "@/lib/tiers";
import { readReason, type AdminFormState } from "../form-state";
import { TIER_EDITABLE_STATUSES } from "./form-state";

export async function setProjectTier(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const projectId = String(formData.get("projectId") ?? "");
  const tier = Number(formData.get("tier"));
  if (!isTier(tier)) return { error: "Pick a tier." };

  const db = await getDb();
  const error = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({ tier: projects.tier })
      .from(projects)
      .where(and(eq(projects.id, projectId), inArray(projects.status, [...TIER_EDITABLE_STATUSES])))
      .for("update");
    if (!project) return "The design was already decided, so the tier can't change.";
    if (project.tier === tier) return;
    await tx.update(projects).set({ tier }).where(eq(projects.id, projectId));
    await logAudit(admin.id, "project.tier", "project", projectId, { from: project.tier, to: tier }, tx);
  });
  if (error) return { error };
  revalidatePath("/admin", "layout");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { savedId: crypto.randomUUID() };
}

/** Puts a project in Explore's staff picks, or takes it out. Sending it twice changes nothing. */
export async function setStaffPick(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const projectId = String(formData.get("projectId") ?? "");
  const picked = formData.get("picked") === "true";
  // Only projects Explore can show get picked. Taking one out always works.
  if (picked && !(await getLikeState(projectId, null))) return;

  const db = await getDb();
  await db.transaction(async (tx) => {
    const changed = picked
      ? await tx.insert(staffPicks).values({ projectId, pickedById: admin.id }).onConflictDoNothing().returning()
      : await tx.delete(staffPicks).where(eq(staffPicks.projectId, projectId)).returning();
    if (changed.length === 0) return;
    const action = picked ? "project.staff_pick" : "project.staff_unpick";
    await logAudit(admin.id, action, "project", projectId, undefined, tx);
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/explore");
}

/** Everywhere that shows a project to someone. */
async function revalidateProject(projectId: string, ownerId: string) {
  const db = await getDb();
  const [owner] = await db.select({ number: users.number }).from(users).where(eq(users.id, ownerId)).limit(1);
  revalidatePath("/admin", "layout");
  revalidatePath("/explore");
  revalidatePath(`/projects/${projectId}`);
  if (owner) revalidatePath(profileHref(owner.number));
}

/** Hides a project from everyone but its maker and staff. The maker isn't told. */
export async function shadowBanProject(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const projectId = String(formData.get("projectId") ?? "");
  const { reason, error } = readReason(formData);
  if (error) return { error };

  const db = await getDb();
  const ownerId = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({ ownerId: projects.ownerId })
      .from(projects)
      .where(eq(projects.id, projectId))
      .for("update");
    if (!project) return null;
    const [banned] = await tx
      .insert(projectShadowBans)
      .values({ projectId, reason, bannedById: admin.id })
      .onConflictDoNothing()
      .returning({ projectId: projectShadowBans.projectId });
    if (banned) await logAudit(admin.id, "project.shadow_ban", "project", projectId, { reason }, tx);
    return project.ownerId;
  });
  if (!ownerId) return { error: "That project doesn't exist." };
  await revalidateProject(projectId, ownerId);
  return { savedId: crypto.randomUUID() };
}

export async function shadowUnbanProject(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const projectId = String(formData.get("projectId") ?? "");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [ban] = await tx.delete(projectShadowBans).where(eq(projectShadowBans.projectId, projectId)).returning();
    if (ban) await logAudit(admin.id, "project.shadow_unban", "project", projectId, undefined, tx);
  });
  const [project] = await db.select({ ownerId: projects.ownerId }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (project) await revalidateProject(projectId, project.ownerId);
}

/** Deletes a project that never got an approval. A copy stays under Deleted. */
export async function deleteProjectAsAdmin(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const projectId = String(formData.get("projectId") ?? "");
  const { reason, error } = readReason(formData);
  if (error) return { error };

  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    const deleted = await deleteProjectKeepingCopy(tx, projectId, {
      deletedById: admin.id,
      reason,
      refuse: ({ reviews }, inAirtable) => {
        if (inAirtable || reviews.some((r) => r.result === "approved")) {
          return "This project has an approval, so it can't be deleted. Shadow ban it instead.";
        }
      },
    });
    if (!deleted || "error" in deleted) return deleted;
    const { project, entries } = deleted.copy;
    await logAudit(admin.id, "project.delete", "project", projectId, {
      title: project.title,
      category: project.category,
      tier: project.tier,
      entries: entries.length,
      minutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
      reason,
      status: project.status,
    }, tx);
    return deleted;
  });
  if (!result) return { error: "That project doesn't exist." };
  if ("error" in result) return { error: result.error };
  await revalidateProject(projectId, result.copy.project.ownerId);
  revalidatePath("/hangar");
  redirect("/admin/projects?status=deleted");
}
