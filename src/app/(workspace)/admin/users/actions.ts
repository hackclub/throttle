"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { isBanned } from "@/lib/db/bans";
import { fuelAdjustments, sessions, userBans, users } from "@/lib/db/schema";
import {
  MAX_FUEL_CHANGE,
  MAX_REASON_CHARS,
  MIN_REASON_CHARS,
  type AdminFormState,
} from "../form-state";
import { ROLES, type Role, type RoleState } from "./form-state";

export async function setUserRole(_prev: RoleState, formData: FormData): Promise<RoleState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "") as Role;

  if (!ROLES.includes(role)) return { error: "Pick a role." };
  if (userId === admin.id && role !== "admin") return { error: "You can't demote yourself." };

  const db = await getDb();
  const [target] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!target) return { error: "That user doesn't exist." };
  if (target.role === role) return { saved: true };

  if (role !== "maker" && (await isBanned(userId))) return { error: "They're banned. Unban them first." };

  await db.update(users).set({ role }).where(eq(users.id, userId));
  await logAudit(admin.id, "user.role", "user", userId, { from: target.role, to: role });

  revalidatePath("/admin", "layout");
  return { saved: true };
}

function readReason(formData: FormData): { reason: string; error?: string } {
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < MIN_REASON_CHARS) return { reason, error: "Say why." };
  if (reason.length > MAX_REASON_CHARS) return { reason, error: `Keep the reason under ${MAX_REASON_CHARS} characters.` };
  return { reason };
}

class BelowZero extends Error {}

/** Gives or takes fuel by hand. Never leaves someone below zero. */
export async function adjustFuel(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const id = String(formData.get("requestKey") ?? "");
  const amount = Number(String(formData.get("amount") ?? "").trim().replace(/,/g, "") || NaN);
  const { reason, error } = readReason(formData);

  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_FUEL_CHANGE) {
    return { error: `Enter a whole number, up to ${MAX_FUEL_CHANGE.toLocaleString("en-US")}. Use a minus to take fuel away.` };
  }
  if (error) return { error };
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "That didn't work. Refresh and try again." };

  const db = await getDb();
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  if (!target) return { error: "That user doesn't exist." };
  try {
    await db.transaction(async (tx) => {
      const [added] = await tx
        .insert(fuelAdjustments)
        .values({ id, userId, adminId: admin.id, amount, reason })
        .onConflictDoNothing()
        .returning({ id: fuelAdjustments.id });
      if (!added) return; // The same form, sent twice.
      const [changed] = await tx
        .update(users)
        .set({ fuel: sql`${users.fuel} + ${amount}` })
        .where(and(eq(users.id, userId), sql`${users.fuel} + ${amount} >= 0`))
        .returning({ fuel: users.fuel });
      if (!changed) throw new BelowZero(); // undoes the adjustment
      await logAudit(admin.id, "user.fuel", "user", userId, { amount, reason, balance: changed.fuel }, tx);
    });
  } catch (err) {
    if (err instanceof BelowZero) return { error: "They don't have that much fuel." };
    throw err;
  }
  revalidatePath("/", "layout");
  return { savedId: id };
}

/** Signs someone out everywhere and stops them signing in again. */
export async function banUser(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const { reason, error } = readReason(formData);
  if (error) return { error };

  const db = await getDb();
  const problem = await db.transaction(async (tx) => {
    const [target] = await tx.select({ role: users.role }).from(users).where(eq(users.id, userId)).for("update");
    if (!target) return "That user doesn't exist.";
    if (target.role !== "maker") return "You can't ban a reviewer or admin. Change their role to maker first.";
    const [banned] = await tx
      .insert(userBans)
      .values({ userId, reason, bannedById: admin.id })
      .onConflictDoNothing()
      .returning({ userId: userBans.userId });
    if (!banned) return "They're already banned.";
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await logAudit(admin.id, "user.ban", "user", userId, { reason }, tx);
  });
  if (problem) return { error: problem };
  revalidatePath("/admin", "layout");
  return { savedId: crypto.randomUUID() };
}

export async function unbanUser(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [ban] = await tx.delete(userBans).where(eq(userBans.userId, userId)).returning();
    if (ban) await logAudit(admin.id, "user.unban", "user", userId, { reason: ban.reason }, tx);
  });
  revalidatePath("/admin", "layout");
}
