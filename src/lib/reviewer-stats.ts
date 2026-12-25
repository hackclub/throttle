import "server-only";
import { and, count, desc, eq, gte, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import { reviews, submissions, users, type User } from "@/lib/db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;

export type Week = {
  start: Date;
  /** The Sunday. */
  end: Date;
  previous: string;
  /** Null on the current week. */
  next: string | null;
};

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

function mondayOf(date: Date): Date {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY_MS);
}

/** The week holding ?week=2026-12-25, or this one if that's missing, invalid or in the future. */
export function parseWeek(value: string | string[] | undefined, now: Date): Week {
  const current = mondayOf(now);
  const v = Array.isArray(value) ? value[0] : value;
  const asked = v && /^20\d\d-\d\d-\d\d$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
  const start = asked && !Number.isNaN(asked.getTime()) && asked < current ? mondayOf(asked) : current;
  return {
    start,
    end: new Date(start.getTime() + 6 * DAY_MS),
    previous: isoDay(new Date(start.getTime() - 7 * DAY_MS)),
    next: start < current ? isoDay(new Date(start.getTime() + 7 * DAY_MS)) : null,
  };
}

export type ReviewerRow = Pick<User, "id" | "number" | "role" | "avatarUrl"> & {
  name: string;
  total: number;
  approved: number;
  returned: number;
  rejected: number;
  /** Average time from being submitted to being decided. */
  waitSeconds: number | null;
};

/** Everyone who can review, plus anyone who did that week. Most reviews first. */
export async function listReviewers(week: Week): Promise<ReviewerRow[]> {
  const db = await getDb();
  const only = (condition: ReturnType<typeof sql>) =>
    sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
  const total = count(reviews.id);
  return db
    .select({
      id: users.id,
      number: users.number,
      role: users.role,
      avatarUrl: users.avatarUrl,
      name: displayNameSql<string>(users),
      total,
      approved: only(sql`${reviews.result} = 'approved'`),
      returned: only(sql`${reviews.result} = 'returned'`),
      rejected: only(sql`${reviews.result} = 'rejected'`),
      waitSeconds: sql<number | null>`avg(extract(epoch from (${reviews.createdAt} - ${submissions.createdAt})))`.mapWith(
        Number,
      ),
    })
    .from(users)
    .leftJoin(
      reviews,
      and(
        eq(reviews.reviewerId, users.id),
        gte(reviews.createdAt, week.start),
        lt(reviews.createdAt, new Date(week.end.getTime() + DAY_MS)),
      ),
    )
    .leftJoin(submissions, eq(reviews.submissionId, submissions.id))
    .where(or(ne(users.role, "maker"), sql`${reviews.id} is not null`))
    .groupBy(users.id)
    .orderBy(desc(total), users.number);
}
