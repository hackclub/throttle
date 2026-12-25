import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { seal, unseal } from "@/lib/auth/crypto";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { hackatimeAccounts, projectHackatime, projects, type LogEntry, type Project } from "@/lib/db/schema";
import type { HackatimeStatus, HackatimeTime } from "@/lib/hackatime-time";
import { OPEN_STATUSES, logPhaseFor } from "@/lib/status";

// Makers connect Hackatime once, then link projects to their aircraft. The
// API is documented at https://hackatime.hackclub.com/docs/oauth/oauth-apps.
// Times are whole seconds since 1970, which is what Hackatime takes.

export const HACKATIME_COOKIE = "throttle_hackatime_oauth";
export const HACKATIME_COOKIE_MAX_AGE = 10 * 60;

const TIMEOUT_MS = 15_000;

/** Hackatime answers for up to 366 days at once. It's also how far back a linked project counts. */
const MAX_RANGE = 365 * 86_400;

function baseUrl(): string {
  return (process.env.HACKATIME_URL || "https://hackatime.hackclub.com").replace(/\/+$/, "");
}

function credentials() {
  const clientId = process.env.HACKATIME_CLIENT_ID;
  const clientSecret = process.env.HACKATIME_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function hackatimeRedirectUri(): string {
  return `${appUrl()}/api/hackatime/callback`;
}

/** Where to send the maker to approve access, or null if Hackatime isn't set up. */
export function hackatimeAuthorizeUrl(state: string, codeChallenge: string): string | null {
  const creds = credentials();
  if (!creds) return null;
  const params = new URLSearchParams({
    response_type: "code",
    client_id: creds.clientId,
    redirect_uri: hackatimeRedirectUri(),
    // Not "profile": that includes email addresses, and we don't need them.
    scope: "read",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${baseUrl()}/oauth/authorize?${params}`;
}

/** Null if Hackatime turned the token down: it was revoked, or the person is banned. */
async function get(token: string, path: string, params: URLSearchParams): Promise<unknown | null> {
  const res = await fetch(`${baseUrl()}/api/v1/authenticated/${path}?${params}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Hackatime ${path} failed: ${res.status}`);
  return res.json();
}

const timeSchema = z.object({
  user_id: z.number().int(),
  banned: z.boolean(),
  total_seconds: z.number().min(0),
  ai_seconds: z.number().min(0),
  lapse_seconds: z.number().min(0),
});

type Range = { start: number; end: number };

/** Null for the same reasons as get(). */
async function projectTime(token: string, project: string, range: Range) {
  const total = { userId: 0, seconds: 0, aiSeconds: 0 };
  for (let start = range.start; start < range.end; start += MAX_RANGE) {
    const time = await timeWithin(token, project, { start, end: Math.min(start + MAX_RANGE, range.end) });
    if (!time) return null;
    total.userId = time.userId;
    total.seconds += time.seconds;
    total.aiSeconds += time.aiSeconds;
  }
  return total;
}

async function timeWithin(token: string, project: string, range: Range) {
  const params = new URLSearchParams({ start_date: String(range.start), end_date: String(range.end) });
  // As a list, so a comma in the name doesn't split it in two.
  params.append("projects[]", project);
  const body = await get(token, "project_time", params);
  if (!body) return null;
  const time = timeSchema.parse(body);
  if (time.banned) return null;
  // Lapses synced to Hackatime are left out. They're attached to journal entries,
  // so they'd be counted twice.
  const seconds = Math.max(0, Math.round(time.total_seconds - time.lapse_seconds));
  return { userId: time.user_id, seconds, aiSeconds: Math.min(seconds, Math.round(time.ai_seconds)) };
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

// Tokens are encrypted with a key made from the client secret, so a copy of the
// database alone can't read anyone's coding time. Changing the secret means
// everyone has to connect again.
const TOKEN_KEY = "throttle-hackatime-token";

const tokenSchema = z.object({ access_token: z.string().min(1) });

/** Trades the code from Hackatime for a token and saves it for this user. */
export async function connectHackatime(userId: string, code: string, codeVerifier: string): Promise<void> {
  const creds = credentials();
  if (!creds) throw new Error("HACKATIME_CLIENT_ID or HACKATIME_CLIENT_SECRET is not set");
  const res = await fetch(`${baseUrl()}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: hackatimeRedirectUri(),
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code_verifier: codeVerifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Hackatime token exchange failed: ${res.status}`);
  const { access_token: accessToken } = tokenSchema.parse(await res.json());

  // The answer to any time question says whose account it is.
  const now = nowSeconds();
  const me = await projectTime(accessToken, "throttle", { start: now - 60, end: now });
  if (!me) throw new Error("Hackatime doesn't allow this account");

  const row = { hackatimeId: me.userId, token: seal(accessToken, TOKEN_KEY, creds.clientSecret) };
  const db = await getDb();
  await db
    .insert(hackatimeAccounts)
    .values({ userId, ...row })
    .onConflictDoUpdate({ target: hackatimeAccounts.userId, set: { ...row, connectedAt: new Date() } });
}

async function account(userId: string) {
  const creds = credentials();
  if (!creds) return null;
  const db = await getDb();
  const [row] = await db.select().from(hackatimeAccounts).where(eq(hackatimeAccounts.userId, userId)).limit(1);
  const token = row && unseal(row.token, TOKEN_KEY, creds.clientSecret);
  return token ? { token, hackatimeId: row.hackatimeId } : null;
}

export async function hackatimeStatus(userId: string): Promise<HackatimeStatus> {
  if (!credentials()) return "off";
  return (await account(userId)) ? "connected" : "disconnected";
}

const projectsSchema = z.object({
  projects: z.array(z.object({ name: z.string().nullish(), most_recent_heartbeat: z.string().nullish() })),
});

/** Names of the user's Hackatime projects, last worked on first. Null if they need to connect (again). */
export async function myHackatimeProjects(userId: string): Promise<string[] | null> {
  const me = await account(userId);
  const body = me && (await get(me.token, "projects", new URLSearchParams()));
  if (!body) return null;
  const when = (p: { most_recent_heartbeat?: string | null }) => Date.parse(p.most_recent_heartbeat ?? "") || 0;
  const names = projectsSchema
    .parse(body)
    .projects.toSorted((a, b) => when(b) - when(a))
    .flatMap((p) => p.name?.trim() || []);
  return [...new Set(names)];
}

const toSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
const toDate = (seconds: number) => new Date(seconds * 1000);

export type HackatimeRow = typeof projectHackatime.$inferSelect;

/** The Hackatime projects linked to an aircraft. */
export async function listHackatime(projectId: string): Promise<HackatimeRow[]> {
  const db = await getDb();
  return db
    .select()
    .from(projectHackatime)
    .where(eq(projectHackatime.projectId, projectId))
    .orderBy(asc(projectHackatime.name));
}

/** The time that counts for the review of that phase. */
export function hackatimeIn(rows: HackatimeRow[], phase: LogEntry["phase"]): HackatimeTime[] {
  return rows
    .map(({ hackatimeId, name, ...r }) =>
      phase === "design"
        ? { hackatimeId, name, startsAt: r.startsAt, endsAt: r.designUntil, seconds: r.designSeconds, aiSeconds: r.designAiSeconds }
        : { hackatimeId, name, startsAt: r.designUntil, endsAt: r.checkedAt, seconds: r.buildSeconds, aiSeconds: r.buildAiSeconds },
    )
    .filter((t) => t.seconds > 0);
}

/** Once its time counted for an approved design, a link has to stay, or it could count again elsewhere. */
export function canUnlink(row: Pick<HackatimeRow, "startsAt" | "designUntil">, status: Project["status"]): boolean {
  const phase = logPhaseFor(status);
  return OPEN_STATUSES[phase].includes(status) && (phase === "design" || row.designUntil <= row.startsAt);
}

/** A new link with all of the project's time, or null if they need to connect (again). */
export async function measureLink(userId: string, name: string, status: Project["status"]) {
  const me = await account(userId);
  if (!me) return null;
  const end = nowSeconds();
  const start = end - MAX_RANGE;
  const time = await projectTime(me.token, name, { start, end });
  if (!time) return null;
  const row = { hackatimeId: me.hackatimeId, name, startsAt: toDate(start), checkedAt: toDate(end) };
  return logPhaseFor(status) === "design"
    ? { ...row, designUntil: toDate(end), designSeconds: time.seconds, designAiSeconds: time.aiSeconds }
    : { ...row, designUntil: toDate(start), buildSeconds: time.seconds, buildAiSeconds: time.aiSeconds };
}

/**
 * Brings an aircraft's linked time up to now. Does nothing while it's in review
 * or closed, so the hours a reviewer sees can't move. If Hackatime can't be
 * reached the last numbers stay, and the missing time counts next time. Returns
 * whether anything was checked.
 */
export async function refreshHackatime(
  project: Pick<Project, "id" | "ownerId" | "status">,
  rows: HackatimeRow[],
  maxAgeSeconds = 0,
): Promise<boolean> {
  const { status } = project;
  const phase = logPhaseFor(status);
  const end = nowSeconds();
  const old = rows.filter((r) => end - toSeconds(r.checkedAt) > maxAgeSeconds);
  if (old.length === 0 || !OPEN_STATUSES[phase].includes(status)) return false;
  try {
    const me = await account(project.ownerId);
    if (!me) return false;
    const db = await getDb();
    const saved = await Promise.all(
      old.map(async (row) => {
        // They may have connected a different account since.
        if (row.hackatimeId !== me.hackatimeId) return false;
        const start = toSeconds(phase === "design" ? row.startsAt : row.designUntil);
        const time = await projectTime(me.token, row.name, { start, end });
        if (!time) return false;
        await db
          .update(projectHackatime)
          .set(
            phase === "design"
              ? { designSeconds: time.seconds, designAiSeconds: time.aiSeconds, designUntil: toDate(end), checkedAt: toDate(end) }
              : { buildSeconds: time.seconds, buildAiSeconds: time.aiSeconds, checkedAt: toDate(end) },
          )
          .where(
            and(
              eq(projectHackatime.hackatimeId, row.hackatimeId),
              eq(projectHackatime.name, row.name),
              // Not if it went to a reviewer in the meantime.
              sql`exists (select 1 from ${projects} where ${projects.id} = ${project.id} and ${projects.status} = ${status})`,
            ),
          );
        return true;
      }),
    );
    return saved.some(Boolean);
  } catch (err) {
    console.error("[hackatime] couldn't refresh", err);
    return false;
  }
}

/** The user's Hackatime projects that aren't linked to an aircraft yet. Null if they need to connect (again). */
export async function unlinkedProjects(userId: string): Promise<string[] | null> {
  const names = await myHackatimeProjects(userId);
  const me = names && (await account(userId));
  if (!me) return null;
  const db = await getDb();
  const taken = await db
    .select({ name: projectHackatime.name })
    .from(projectHackatime)
    .where(eq(projectHackatime.hackatimeId, me.hackatimeId));
  return names.filter((name) => !taken.some((t) => t.name === name));
}
