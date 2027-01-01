import "server-only";
import { and, asc, eq, isNull, lt, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { helpReminders, helpTickets } from "@/lib/db/schema";
import { slackCall } from "@/lib/slack-api";
import { helpConfig, logHelpError } from "./config";
import { threadLink } from "./messages";

// Once a day, tells the team which questions nobody has answered.

const CHECK_EVERY_MS = 15 * 60 * 1000;
const HOUR_UTC = 9;
const DAY = 24 * 60 * 60 * 1000;
const MAX_LISTED = 10;

function age(ms: number): string {
  const days = Math.floor(ms / DAY);
  return days === 1 ? "1 day old" : `${days} days old`;
}

async function remind(): Promise<void> {
  const config = helpConfig();
  const now = new Date();
  if (!config || now.getUTCHours() < HOUR_UTC) return;
  const db = await getDb();
  const day = now.toISOString().slice(0, 10);
  // Whoever adds today's row sends it.
  const [mine] = await db.insert(helpReminders).values({ day }).onConflictDoNothing().returning();
  if (!mine) return;

  let done = false;
  try {
    const waiting = await db
      .select()
      .from(helpTickets)
      .where(
        and(
          ne(helpTickets.status, "resolved"),
          isNull(helpTickets.firstReplyAt),
          lt(helpTickets.createdAt, new Date(now.getTime() - DAY)),
        ),
      )
      .orderBy(asc(helpTickets.createdAt));
    if (waiting.length === 0) {
      done = true;
      return;
    }
    const lines = waiting
      .slice(0, MAX_LISTED)
      .map(
        (t) =>
          `• <${threadLink(t.channelId, t.questionTs)}|open question>, ${age(now.getTime() - t.createdAt.getTime())}`,
      );
    if (waiting.length > MAX_LISTED) lines.push(`and ${waiting.length - MAX_LISTED} more`);
    const posted = await slackCall("chat.postMessage", {
      channel: config.ticketsChannel,
      text: ["these are still waiting for a reply:", ...lines].join("\n"),
      unfurl_links: false,
    });
    done = posted.ok;
  } finally {
    // Take the row back so the next check tries again.
    if (!done) await db.delete(helpReminders).where(eq(helpReminders.day, day));
  }
}

const g = globalThis as unknown as { __throttleHelpReminder?: NodeJS.Timeout };

export function startReminder(): void {
  // Dev reloads run this again, and timers would pile up.
  if (g.__throttleHelpReminder) return;
  g.__throttleHelpReminder = setInterval(() => {
    remind().catch((err) => logHelpError("reminder", err));
  }, CHECK_EVERY_MS);
  g.__throttleHelpReminder.unref();
}
