import "server-only";
import { and, eq, gte, isNotNull, isNull, not } from "drizzle-orm";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { isBannedSql } from "@/lib/db/bans";
import { displayNameSql } from "@/lib/db/names";
import { logEntries, resolutions, streakNotices, users } from "@/lib/db/schema";
import { journaledDays } from "@/lib/maker-streak";
import { profileHref } from "@/lib/profiles";
import { escapeSlack, slackCall } from "@/lib/slack-api";
import { syncResolution } from "@/lib/streak-bonuses";
import { DAY_MINUTES, FREEZE_FROM, localHour, resolutionDays, streakDay, streakFrom } from "@/lib/streaks";

// What the bot says about streaks and resolutions, checked every 15 minutes.

const CHECK_EVERY_MS = 15 * 60 * 1000;
/** On the maker's clock, until midnight. */
const DM_FROM_HOUR = 20;
const TOP_DAY_UTC = 0; // Sunday
const TOP_HOUR_UTC = 18;
const TOP_LISTED = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Just the kind of error: the rest could hold what someone typed. */
function logStreakError(what: string, err: unknown): void {
  console.error(`[streaks] ${what} failed: ${err instanceof Error ? err.name : "unknown"}`);
}

/** Whoever adds the row sends it. It's taken back if the send fails, so a later check tries again. */
async function once(key: string, send: () => Promise<boolean>): Promise<void> {
  const db = await getDb();
  const [mine] = await db.insert(streakNotices).values({ key }).onConflictDoNothing().returning();
  if (!mine) return;
  let done = false;
  try {
    done = await send();
  } finally {
    if (!done) await db.delete(streakNotices).where(eq(streakNotices.key, key));
  }
}

async function post(channel: string, text: string): Promise<boolean> {
  return (await slackCall("chat.postMessage", { channel, text, unfurl_links: false })).ok;
}

/** Marks resolutions as kept that nothing else caught. */
async function syncOpen(now: Date): Promise<void> {
  const db = await getDb();
  const open = await db
    .select({
      userId: resolutions.userId,
      goalDays: resolutions.goalDays,
      startsOn: resolutions.startsOn,
      timeZone: users.timeZone,
    })
    .from(resolutions)
    .innerJoin(users, eq(resolutions.userId, users.id))
    .where(isNull(resolutions.keptAt));
  const logged = await journaledDays(open.map((r) => r.userId));
  for (const r of open) {
    const streak = streakFrom(logged.get(r.userId) ?? [], streakDay(now, r.timeZone));
    // syncResolution only has something to do once the goal is reached.
    if (resolutionDays(streak, r.startsOn) < r.goalDays) continue;
    await syncResolution(r.userId).catch((err) => logStreakError("resolution sync", err));
  }
}

/** DMs anyone whose streak ends tonight. */
async function warn(now: Date): Promise<void> {
  const db = await getDb();
  const people = await db
    .select({ id: users.id, slackId: users.slackId, timeZone: users.timeZone })
    .from(users)
    .where(
      and(isNotNull(users.timeZone), isNotNull(users.slackId), eq(users.streakDms, true), not(isBannedSql(users.id))),
    );
  const evening = people.filter((p) => localHour(now, p.timeZone) >= DM_FROM_HOUR);
  const logged = await journaledDays(evening.map((p) => p.id));
  for (const p of evening) {
    const today = streakDay(now, p.timeZone);
    const streak = streakFrom(logged.get(p.id) ?? [], today);
    if (streak.todayDone || streak.current < FREEZE_FROM || !p.slackId) continue;
    const slackId = p.slackId;
    const left = DAY_MINUTES - streak.todayMinutes;
    const minutes = `${left} more ${left === 1 ? "minute" : "minutes"}`;
    const text = streak.frozenDay
      ? `heya, your ${streak.current} day streak ends tonight! journal ${minutes} before 3am to keep it`
      : `heya, your ${streak.current} day streak needs ${minutes} before 3am. if you miss it your freeze saves it, but you only get one`;
    await once(`dm:${p.id}:${today}`, () =>
      post(slackId, `${text}\nyou can turn these off in the <${appUrl()}/hangar|hangar>`),
    ).catch((err) => logStreakError("streak dm", err));
  }
}

/** The longest streaks going, once on Sunday evening. Only what everyone can see. */
async function postTop(now: Date, channel: string): Promise<void> {
  if (now.getUTCDay() !== TOP_DAY_UTC || now.getUTCHours() < TOP_HOUR_UTC) return;
  await once(`top:${now.toISOString().slice(0, 10)}`, async () => {
    const db = await getDb();
    // A streak that's still going has an entry from the last few days.
    const people = await db
      .selectDistinct({ id: users.id, name: displayNameSql<string>(users), timeZone: users.timeZone })
      .from(users)
      .innerJoin(logEntries, eq(logEntries.authorId, users.id))
      .where(and(gte(logEntries.createdAt, new Date(now.getTime() - 5 * DAY_MS)), not(isBannedSql(users.id))));
    const logged = await journaledDays(
      people.map((p) => p.id),
      { publicOnly: true },
    );
    const top = people
      .map((p) => ({ name: p.name, days: streakFrom(logged.get(p.id) ?? [], streakDay(now, p.timeZone)).current }))
      .filter((p) => p.days >= FREEZE_FROM)
      .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name))
      .slice(0, TOP_LISTED);
    if (top.length === 0) return true;
    const lines = top.map((p, i) => {
      // Escaped, and any @ broken up, so a name can't ping anyone.
      const name = escapeSlack(p.name.replace(/\s+/g, " ")).replace(/@/g, "@\u200b");
      return `${i + 1}. ${name}, ${p.days} days`;
    });
    return post(channel, ["top streaks right now", ...lines].join("\n"));
  });
}

/** Says well done to anyone who kept their resolution and hasn't heard it yet. */
async function shoutOut(now: Date, channel: string): Promise<void> {
  const db = await getDb();
  const said = new Set((await db.select({ key: streakNotices.key }).from(streakNotices)).map((n) => n.key));
  const kept = (
    await db
      .select({
        userId: resolutions.userId,
        goalDays: resolutions.goalDays,
        startsOn: resolutions.startsOn,
        timeZone: users.timeZone,
        slackId: users.slackId,
        name: displayNameSql<string>(users),
        number: users.number,
      })
      .from(resolutions)
      .innerJoin(users, eq(resolutions.userId, users.id))
      .where(and(isNotNull(resolutions.keptAt), not(isBannedSql(users.id))))
  ).filter((r) => !said.has(`kept:${r.userId}`));
  const logged = await journaledDays(
    kept.map((r) => r.userId),
    { publicOnly: true },
  );
  for (const r of kept) {
    const streak = streakFrom(logged.get(r.userId) ?? [], streakDay(now, r.timeZone));
    if (resolutionDays(streak, r.startsOn) < r.goalDays) continue;
    const who = r.slackId ? `<@${r.slackId}>` : escapeSlack(r.name).replace(/@/g, "@\u200b");
    const text = `${who} kept their resolution and journaled on ${r.goalDays} days :tada: <${appUrl()}${profileHref(r.number)}|see their profile>`;
    await once(`kept:${r.userId}`, () => post(channel, text)).catch((err) => logStreakError("shout out", err));
  }
}

async function check(): Promise<void> {
  const now = new Date();
  // Each on its own, so one going wrong doesn't stop the others.
  await syncOpen(now).catch((err) => logStreakError("sync", err));
  if (!process.env.SLACK_BOT_TOKEN) return;
  await warn(now).catch((err) => logStreakError("streak dms", err));
  const channel = process.env.SLACK_CHANNEL_ID;
  if (!channel) return;
  await postTop(now, channel).catch((err) => logStreakError("top streaks", err));
  await shoutOut(now, channel).catch((err) => logStreakError("shout outs", err));
}

const g = globalThis as unknown as { __throttleStreakTimer?: NodeJS.Timeout };

export function startStreakTimer(): void {
  // Dev reloads run this again, and timers would pile up.
  if (g.__throttleStreakTimer) return;
  g.__throttleStreakTimer = setInterval(() => {
    check().catch((err) => logStreakError("check", err));
  }, CHECK_EVERY_MS);
  g.__throttleStreakTimer.unref();
}
