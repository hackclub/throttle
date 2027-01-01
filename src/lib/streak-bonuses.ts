import "server-only";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { getDb, type Db } from "@/lib/db";
import { fuelBonuses, logEntries, projects, resolutions, reviews, submissions, users } from "@/lib/db/schema";
import { entryDaySql, journaledDays } from "@/lib/maker-streak";
import {
  RESOLUTION_PERCENT,
  bestStreakBetween,
  bonusFuel,
  resolutionDays,
  streakDay,
  streakFrom,
  streakPercent,
} from "@/lib/streaks";

// Extra fuel for streaks and kept resolutions. The rules are in lib/streaks.ts.

export type Bonus = {
  reviewId: string;
  kind: (typeof fuelBonuses.$inferInsert)["kind"];
  percent: number;
  /** reviews.fuel, which is what the percentage is of. */
  baseFuel: number;
};

/** What a Build Review submitted then would get on top, as things stand now. */
export async function bonusPercents(
  ownerId: string,
  projectCreatedAt: Date,
  submittedAt: Date,
): Promise<{ streakDays: number; streakPercent: number; resolutionPercent: number; resolution: "none" | "open" | "kept" }> {
  const db = await getDb();
  const [[user], [resolution], logged] = await Promise.all([
    db.select({ timeZone: users.timeZone }).from(users).where(eq(users.id, ownerId)).limit(1),
    db.select({ keptAt: resolutions.keptAt }).from(resolutions).where(eq(resolutions.userId, ownerId)).limit(1),
    journaledDays([ownerId]),
  ]);
  const zone = user?.timeZone ?? null;
  const from = streakDay(projectCreatedAt, zone);
  const to = streakDay(submittedAt, zone);
  const streakDays = bestStreakBetween(streakFrom(logged.get(ownerId) ?? [], to), from, to);
  const state = !resolution ? "none" : resolution.keptAt ? "kept" : "open";
  return {
    streakDays,
    streakPercent: streakPercent(streakDays),
    resolutionPercent: state === "kept" ? RESOLUTION_PERCENT : 0,
    resolution: state,
  };
}

/**
 * Holds someone still while a bonus or their resolution is worked out, so a review
 * being approved and a resolution being kept can't miss each other. "no key update"
 * is the lock that changing their fuel takes anyway: it queues these up without
 * blocking rows that only point at them, which FOR UPDATE would, and two reviewers
 * approving each other's aircraft would deadlock.
 */
export async function lockMaker(tx: Db, userId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
}

/**
 * Records bonuses and adds their fuel to the maker, inside the caller's
 * transaction. Zero amounts and ones already paid are left out. Returns what was paid.
 */
export async function payBonuses(tx: Db, userId: string, bonuses: Bonus[]) {
  const rows = bonuses
    .map(({ reviewId, kind, percent, baseFuel }) => ({ reviewId, kind, userId, percent, fuel: bonusFuel(baseFuel, percent) }))
    .filter((row) => row.fuel > 0);
  if (rows.length === 0) return [];
  const paid = await tx.insert(fuelBonuses).values(rows).onConflictDoNothing().returning({
    reviewId: fuelBonuses.reviewId,
    kind: fuelBonuses.kind,
    percent: fuelBonuses.percent,
    fuel: fuelBonuses.fuel,
  });
  const total = paid.reduce((sum, row) => sum + row.fuel, 0);
  if (total > 0) {
    await tx.update(users).set({ fuel: sql`${users.fuel} + ${total}` }).where(eq(users.id, userId));
  }
  return paid;
}

/** The bonuses on a Build Review that was just approved, in the transaction that approved it. */
export async function payReviewBonuses(
  tx: Db,
  { userId, reviewId, fuel, streak }: { userId: string; reviewId: string; fuel: number; streak: number },
) {
  await lockMaker(tx, userId);
  // A review from before the resolution was made gets nothing from it. The
  // database compares the times, since JavaScript would round them.
  const [kept] = await tx
    .select({ userId: resolutions.userId })
    .from(resolutions)
    .innerJoin(reviews, eq(reviews.id, reviewId))
    .where(and(eq(resolutions.userId, userId), isNotNull(resolutions.keptAt), gte(reviews.createdAt, resolutions.createdAt)));
  return payBonuses(tx, userId, [
    { reviewId, kind: "streak", percent: streak, baseFuel: fuel },
    ...(kept ? [{ reviewId, kind: "resolution" as const, percent: RESOLUTION_PERCENT, baseFuel: fuel }] : []),
  ]);
}

/**
 * Brings someone's resolution up to date: kept once the goal is reached, which
 * also tops up the Build Reviews approved since they made it. Deleted entries can
 * un-keep it, until a bonus has been paid for it.
 */
export async function syncResolution(userId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await lockMaker(tx, userId);
    const [resolution] = await tx.select().from(resolutions).where(eq(resolutions.userId, userId)).limit(1);
    if (!resolution) return;
    const [user] = await tx.select({ timeZone: users.timeZone }).from(users).where(eq(users.id, userId)).limit(1);
    // Read here rather than with journaledDays, so it's counted under the lock.
    const logged = await tx
      .select({ day: entryDaySql, minutes: sql<number>`sum(${logEntries.minutes})`.mapWith(Number) })
      .from(logEntries)
      .where(eq(logEntries.authorId, userId))
      .groupBy(entryDaySql);
    const streak = streakFrom(logged, streakDay(new Date(), user?.timeZone ?? null));
    const reached = resolutionDays(streak, resolution.startsOn) >= resolution.goalDays;
    const mine = eq(resolutions.userId, userId);

    if (reached && !resolution.keptAt) {
      await tx.update(resolutions).set({ keptAt: new Date() }).where(mine);
      const approved = await tx
        .select({ reviewId: reviews.id, fuel: reviews.fuel })
        .from(reviews)
        .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
        .innerJoin(projects, eq(reviews.projectId, projects.id))
        .innerJoin(resolutions, eq(resolutions.userId, projects.ownerId))
        .where(
          and(
            eq(projects.ownerId, userId),
            eq(reviews.result, "approved"),
            eq(submissions.kind, "flight"),
            gte(reviews.createdAt, resolutions.createdAt),
          ),
        );
      const paid = await payBonuses(
        tx,
        userId,
        approved.map((r) => ({ reviewId: r.reviewId, kind: "resolution", percent: RESOLUTION_PERCENT, baseFuel: r.fuel })),
      );
      await logAudit(null, "resolution.kept", "user", userId, { goalDays: resolution.goalDays, bonuses: paid }, tx);
    } else if (!reached && resolution.keptAt) {
      const [paid] = await tx
        .select({ reviewId: fuelBonuses.reviewId })
        .from(fuelBonuses)
        .where(and(eq(fuelBonuses.userId, userId), eq(fuelBonuses.kind, "resolution")))
        .limit(1);
      if (paid) return;
      await tx.update(resolutions).set({ keptAt: null }).where(mine);
      await logAudit(null, "resolution.unkept", "user", userId, { goalDays: resolution.goalDays }, tx);
    }
  });
}
