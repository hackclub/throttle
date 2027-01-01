import "server-only";
import { count, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { dailyVisits, fuelBonuses, logEntries, projects, reviews, submissions, users } from "@/lib/db/schema";
import { grantSent } from "@/lib/reviews";

const today = sql`(now() at time zone 'UTC')::date`;

export async function getProgramStats(days: 7 | 30) {
  const db = await getDb();
  const start = sql`(${today} - ${days - 1}::int)`;
  const since = sql`(${start}::timestamp at time zone 'UTC')`;
  const [daily, [accounts], [presence], stages, [work], decisions, [bonus]] = await Promise.all([
    db.select({
      day: sql<string>`calendar.day::text`,
      signups: sql<number>`coalesce(signups.total, 0)`.mapWith(Number),
      visitors: sql<number | null>`case when calendar.day >= tracking.first_day
        then coalesce(visits.total, 0) end`.mapWith(Number),
      authors: sql<number>`coalesce(logs.authors, 0)`.mapWith(Number),
      posts: sql<number>`coalesce(logs.posts, 0)`.mapWith(Number),
      minutes: sql<number>`coalesce(logs.minutes, 0)`.mapWith(Number),
    }).from(sql`(
      select ${today} - n as day from generate_series(0, ${days - 1}::int) as n
    ) calendar
    cross join (select min(day) as first_day from ${dailyVisits}) tracking
    left join (
      select day, count(*) as total from ${dailyVisits} where day >= ${start} group by day
    ) visits using (day)
    left join (
      select (created_at at time zone 'UTC')::date as day, count(*) as total
      from ${users} where hca_id is not null and created_at >= ${since} group by 1
    ) signups using (day)
    left join (
      select (created_at at time zone 'UTC')::date as day, count(distinct author_id) as authors,
        count(*) as posts, sum(minutes) as minutes
      from ${logEntries} where created_at >= ${since} group by 1
    ) logs using (day)`).orderBy(sql`calendar.day desc`),
    db.select({
      total: count(),
      new: sql<number>`count(*) filter (where ${users.createdAt} >= ${since})`.mapWith(Number),
    }).from(users).where(isNotNull(users.hcaId)),
    db.select({
      online: sql<number>`count(distinct ${dailyVisits.userId}) filter (
        where ${dailyVisits.lastSeenAt} >= now() - interval '5 minutes')`.mapWith(Number),
    }).from(dailyVisits).where(sql`${dailyVisits.day} >= ${today} - 1`),
    db.select({ status: projects.status, total: count() }).from(projects).groupBy(projects.status),
    db.select({
      authors: sql<number>`count(distinct ${logEntries.authorId})`.mapWith(Number),
      posts: count(),
      design: sql<number>`coalesce(sum(${logEntries.minutes}) filter (where ${logEntries.phase} = 'design'), 0)`.mapWith(Number),
      build: sql<number>`coalesce(sum(${logEntries.minutes}) filter (where ${logEntries.phase} = 'build'), 0)`.mapWith(Number),
    }).from(logEntries).where(sql`${logEntries.createdAt} >= ${since}`),
    db.select({
      kind: submissions.kind,
      total: count(),
      approved: sql<number>`count(*) filter (where ${reviews.result} = 'approved')`.mapWith(Number),
      returned: sql<number>`count(*) filter (where ${reviews.result} = 'returned')`.mapWith(Number),
      rejected: sql<number>`count(*) filter (where ${reviews.result} = 'rejected')`.mapWith(Number),
      turnaround: sql<number>`avg(extract(epoch from (${reviews.createdAt} - ${submissions.createdAt})))`.mapWith(Number),
      hours: sql<number>`coalesce(sum(coalesce(${reviews.hoursOverride}, ${reviews.hoursSubmitted}))
        filter (where ${reviews.result} = 'approved'), 0)`.mapWith(Number),
      grants: sql<number>`coalesce(sum(${reviews.grantCents}) filter (where ${reviews.result} = 'approved'), 0)`.mapWith(Number),
      sent: sql<number>`coalesce(sum(${reviews.grantCents}) filter (where ${reviews.result} = 'approved' and ${grantSent}), 0)`.mapWith(Number),
      fuel: sql<number>`coalesce(sum(${reviews.fuel}) filter (where ${reviews.result} = 'approved'), 0)`.mapWith(Number),
    }).from(reviews)
      .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
      .where(sql`${reviews.createdAt} >= ${since}`)
      .groupBy(submissions.kind),
    // By when they were paid, which for a resolution can be well after the review.
    db.select({ fuel: sql<number>`coalesce(sum(${fuelBonuses.fuel}), 0)`.mapWith(Number) })
      .from(fuelBonuses).where(sql`${fuelBonuses.createdAt} >= ${since}`),
  ]);

  if (bonus.fuel > 0) {
    const flight = decisions.find((d) => d.kind === "flight");
    if (flight) flight.fuel += bonus.fuel;
    else decisions.push({ kind: "flight", total: 0, approved: 0, returned: 0, rejected: 0, turnaround: 0, hours: 0, grants: 0, sent: 0, fuel: bonus.fuel });
  }

  return { daily, accounts, presence, stages, work, decisions };
}
