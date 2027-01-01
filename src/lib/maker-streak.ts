import "server-only";
import { cache } from "react";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { fuelBonuses, logEntries, projectShadowBans, resolutions, users } from "@/lib/db/schema";
import {
  addDays,
  nextStreakBonus,
  resolutionDays,
  resolutionDaysLeft,
  resolutionMaxGoal,
  streakDay,
  streakFrom,
  streakPercent,
  type DayMinutes,
  type Streak,
} from "@/lib/streaks";

// Reads for streaks and resolutions. The rules are in lib/streaks.ts.

/** Entries from before streaks have no day, so theirs is worked out in UTC. */
export const entryDaySql = sql<string>`to_char(coalesce(${logEntries.day}, ((${logEntries.createdAt} at time zone 'UTC') - interval '3 hours')::date), 'YYYY-MM-DD')`;

/**
 * Minutes journaled per day, for each of these people. `publicOnly` leaves out
 * shadow banned projects, for anything other people see.
 */
export async function journaledDays(
  userIds: string[],
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Promise<Map<string, DayMinutes[]>> {
  const byUser = new Map<string, DayMinutes[]>(userIds.map((id) => [id, []]));
  if (userIds.length === 0) return byUser;
  const db = await getDb();
  const rows = await db
    .select({
      userId: logEntries.authorId,
      day: entryDaySql,
      minutes: sql<number>`sum(${logEntries.minutes})`.mapWith(Number),
    })
    .from(logEntries)
    .where(
      and(
        inArray(logEntries.authorId, userIds),
        publicOnly
          ? notInArray(logEntries.projectId, db.select({ id: projectShadowBans.projectId }).from(projectShadowBans))
          : undefined,
      ),
    )
    .groupBy(logEntries.authorId, entryDaySql);
  for (const { userId, ...day } of rows) byUser.get(userId)?.push(day);
  return byUser;
}

export type ResolutionView = {
  goalDays: number;
  note: string | null;
  startsOn: string;
  /** Days that counted so far. Can go over the goal. */
  doneDays: number;
  /** Null until the goal is reached. It stays once they have it. */
  keptAt: Date | null;
  /** Days left, today included. 0 once it's over. */
  daysLeft: number;
};

export type StreakView = {
  today: string;
  streak: Omit<Streak, "lengths">;
  /** The last 7 days, oldest first, today last. */
  week: { day: string; state: "done" | "frozen" | "missed" | "today" }[];
  /** What the current streak is worth on the aircraft they're working on. */
  percent: number;
  next: { days: number; percent: number } | null;
  resolution: ResolutionView | null;
  /** The highest goal they could still set, counting the days they already did. */
  maxGoal: number;
  timeZone: string | null;
  streakDms: boolean;
};

/** Everything the hangar and a profile show. Null when there's no such person. */
export const getStreakView = cache(
  async (userId: string, publicOnly: boolean = false): Promise<StreakView | null> => {
    const db = await getDb();
    const [[user], [resolution], logged] = await Promise.all([
      db.select({ timeZone: users.timeZone, streakDms: users.streakDms }).from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(resolutions).where(eq(resolutions.userId, userId)).limit(1),
      journaledDays([userId], { publicOnly }),
    ]);
    if (!user) return null;
    const today = streakDay(new Date(), user.timeZone);
    const { lengths, ...streak } = streakFrom(logged.get(userId) ?? [], today);
    return {
      today,
      streak,
      week: Array.from({ length: 7 }, (_, i) => {
        const day = addDays(today, i - 6);
        const state = lengths.has(day)
          ? ("done" as const)
          : day === today
            ? ("today" as const)
            : day === streak.frozenDay
              ? ("frozen" as const)
              : ("missed" as const);
        return { day, state };
      }),
      percent: streakPercent(streak.current),
      next: nextStreakBonus(streak.current),
      resolution: resolution
        ? {
            goalDays: resolution.goalDays,
            note: resolution.note,
            startsOn: resolution.startsOn,
            doneDays: resolutionDays({ ...streak, lengths }, resolution.startsOn),
            keptAt: resolution.keptAt,
            daysLeft: resolutionDaysLeft(today),
          }
        : null,
      maxGoal: resolutionMaxGoal({ ...streak, lengths }, resolution?.startsOn ?? today, today),
      timeZone: user.timeZone,
      streakDms: user.streakDms,
    };
  },
);

/** The bonuses already paid on top of a review's fuel. */
export async function bonusesForReview(reviewId: string) {
  const db = await getDb();
  return db
    .select({ kind: fuelBonuses.kind, percent: fuelBonuses.percent, fuel: fuelBonuses.fuel })
    .from(fuelBonuses)
    .where(eq(fuelBonuses.reviewId, reviewId))
    .orderBy(fuelBonuses.kind);
}
