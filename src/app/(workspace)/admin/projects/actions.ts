"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { projects, staffPicks } from "@/lib/db/schema";
import { getLikeState } from "@/lib/explore";
import { isTier } from "@/lib/tiers";
import type { AdminFormState } from "../form-state";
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
