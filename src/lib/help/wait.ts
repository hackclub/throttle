import "server-only";
import { gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { helpTickets } from "@/lib/db/schema";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;
const MIN_TICKETS = 5;

function roughly(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 10) return "a few minutes";
  if (minutes < 55) return `about ${Math.round(minutes / 10) * 10} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "about an hour" : `about ${hours} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? "about a day" : `about ${days} days`;
}

/** How long a first reply usually takes, or null when there isn't enough to tell. */
export async function typicalWait(): Promise<string | null> {
  const db = await getDb();
  const now = Date.now();
  const rows = await db
    .select({
      createdAt: helpTickets.createdAt,
      firstReplyAt: helpTickets.firstReplyAt,
      asker: helpTickets.askerSlackId,
      resolvedBy: helpTickets.resolvedBySlackId,
      resolvedAt: helpTickets.resolvedAt,
    })
    .from(helpTickets)
    .where(gt(helpTickets.createdAt, new Date(now - WINDOW_DAYS * DAY)));

  const waits: number[] = [];
  for (const row of rows) {
    if (row.firstReplyAt) waits.push(row.firstReplyAt.getTime() - row.createdAt.getTime());
    // Closed by the team without a reply in the thread.
    else if (row.resolvedAt) {
      if (row.resolvedBy !== row.asker) waits.push(row.resolvedAt.getTime() - row.createdAt.getTime());
    }
    // Still waiting after a day counts too, or ignored questions would make us look fast.
    else if (now - row.createdAt.getTime() > DAY) waits.push(now - row.createdAt.getTime());
  }
  if (waits.length < MIN_TICKETS) return null;
  waits.sort((a, b) => a - b);
  const middle = Math.floor(waits.length / 2);
  return roughly(waits.length % 2 ? waits[middle] : (waits[middle - 1] + waits[middle]) / 2);
}
