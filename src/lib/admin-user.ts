import "server-only";
import { and, desc, eq, max, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import {
  dailyVisits,
  fuelAdjustments,
  fuelBonuses,
  hackatimeAccounts,
  lapseAccounts,
  projects,
  reviews,
  shopOrders,
  userBans,
  users,
  type User,
} from "@/lib/db/schema";

const admin = alias(users, "admin");

export type AdminUser = {
  user: User;
  displayName: string;
  ban: { reason: string; byName: string; createdAt: Date } | null;
  lastSeenAt: Date | null;
  hasLapse: boolean;
  hasHackatime: boolean;
  fuel: { earned: number; spent: number; adjusted: number };
  adjustments: { id: string; amount: number; reason: string; adminName: string; createdAt: Date }[];
};

/** Admin only. Takes the number straight from the URL. Null when nobody has it. */
export async function getAdminUser(number: string): Promise<AdminUser | null> {
  if (!/^[1-9]\d{0,8}$/.test(number)) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      user: users,
      displayName: displayNameSql<string>(users),
      banReason: userBans.reason,
      bannedBy: displayNameSql<string | null>(admin),
      bannedAt: userBans.createdAt,
      lapseId: lapseAccounts.userId,
      hackatimeId: hackatimeAccounts.userId,
    })
    .from(users)
    .leftJoin(userBans, eq(userBans.userId, users.id))
    .leftJoin(admin, eq(userBans.bannedById, admin.id))
    .leftJoin(lapseAccounts, eq(lapseAccounts.userId, users.id))
    .leftJoin(hackatimeAccounts, eq(hackatimeAccounts.userId, users.id))
    .where(eq(users.number, Number(number)))
    .limit(1);
  if (!row) return null;

  const userId = row.user.id;
  const total = (column: typeof reviews.fuel | typeof shopOrders.fuel | typeof fuelBonuses.fuel) =>
    sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
  const [[visits], [earned], [bonus], [spent], adjustments] = await Promise.all([
    db.select({ at: max(dailyVisits.lastSeenAt) }).from(dailyVisits).where(eq(dailyVisits.userId, userId)),
    db
      .select({ fuel: total(reviews.fuel) })
      .from(reviews)
      .innerJoin(projects, eq(reviews.projectId, projects.id))
      .where(and(eq(projects.ownerId, userId), eq(reviews.result, "approved"))),
    db.select({ fuel: total(fuelBonuses.fuel) }).from(fuelBonuses).where(eq(fuelBonuses.userId, userId)),
    db
      .select({ fuel: total(shopOrders.fuel) })
      .from(shopOrders)
      .where(and(eq(shopOrders.userId, userId), ne(shopOrders.status, "cancelled"))),
    db
      .select({
        id: fuelAdjustments.id,
        amount: fuelAdjustments.amount,
        reason: fuelAdjustments.reason,
        adminName: displayNameSql<string>(admin),
        createdAt: fuelAdjustments.createdAt,
      })
      .from(fuelAdjustments)
      .innerJoin(admin, eq(fuelAdjustments.adminId, admin.id))
      .where(eq(fuelAdjustments.userId, userId))
      .orderBy(desc(fuelAdjustments.createdAt)),
  ]);

  return {
    user: row.user,
    displayName: row.displayName,
    ban:
      row.banReason && row.bannedAt
        ? { reason: row.banReason, byName: row.bannedBy ?? "someone", createdAt: row.bannedAt }
        : null,
    lastSeenAt: visits?.at ?? null,
    hasLapse: row.lapseId !== null,
    hasHackatime: row.hackatimeId !== null,
    fuel: {
      earned: (earned?.fuel ?? 0) + (bonus?.fuel ?? 0),
      spent: spent?.fuel ?? 0,
      adjusted: adjustments.reduce((sum, a) => sum + a.amount, 0),
    },
    adjustments,
  };
}
