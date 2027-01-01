import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { slackCall } from "@/lib/slack-api";
import { helpConfig } from "./config";

const CACHE_MS = 60_000;

let cached: { channel: string; at: number; ids: Promise<Set<string>> } | null = null;

async function fetchMembers(channel: string): Promise<Set<string>> {
  const ids = new Set<string>();
  let cursor = "";
  do {
    const res = await slackCall(
      "conversations.members",
      { channel, limit: 200, ...(cursor ? { cursor } : {}) },
      { form: true },
    );
    if (!res.ok) {
      // Half a list isn't kept, so the next message asks again.
      cached = null;
      break;
    }
    for (const id of (res.data.members as string[] | undefined) ?? []) ids.add(id);
    cursor = (res.data.response_metadata as { next_cursor?: string } | undefined)?.next_cursor ?? "";
  } while (cursor);
  return ids;
}

/**
 * Everyone in the team channel. Kept for a minute, and shared while it's still
 * loading, so a busy thread doesn't ask over and over.
 */
function teamMembers(channel: string): Promise<Set<string>> {
  if (cached?.channel !== channel || Date.now() - cached.at >= CACHE_MS) {
    cached = { channel, at: Date.now(), ids: fetchMembers(channel) };
  }
  return cached.ids;
}

/** Whether they're on the team: in the team channel, listed as staff, or a reviewer or admin on the site. */
export async function isHelper(slackId: string): Promise<boolean> {
  const staff = (process.env.SLACK_STAFF_IDS ?? "").split(",").map((id) => id.trim());
  if (staff.includes(slackId)) return true;
  const config = helpConfig();
  if (config && (await teamMembers(config.ticketsChannel)).has(slackId)) return true;
  const db = await getDb();
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.slackId, slackId), inArray(users.role, ["reviewer", "admin"])))
    .limit(1);
  return Boolean(user);
}
