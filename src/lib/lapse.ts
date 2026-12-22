import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { lapseAccounts, logEntryLapses } from "@/lib/db/schema";
import type { LapseInfo, LapseStatus } from "@/lib/lapse-time";

// Makers connect their Lapse account once, then attach timelapses to journal
// entries. Lapse's API is documented at https://api.lapse.hackclub.com/docs.

export const LAPSE_COOKIE = "throttle_lapse_oauth";
export const LAPSE_COOKIE_MAX_AGE = 10 * 60;

const TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

function apiUrl(): string {
  return (process.env.LAPSE_API_URL || "https://api.lapse.hackclub.com/api").replace(/\/+$/, "");
}

function credentials() {
  const clientId = process.env.LAPSE_CLIENT_ID;
  const clientSecret = process.env.LAPSE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function lapseRedirectUri(): string {
  return `${appUrl()}/api/lapse/callback`;
}

/** Where to send the maker to approve access, or null if Lapse isn't set up. */
export function lapseAuthorizeUrl(state: string, codeChallenge: string): string | null {
  const creds = credentials();
  if (!creds) return null;
  const params = new URLSearchParams({
    response_type: "code",
    client_id: creds.clientId,
    redirect_uri: lapseRedirectUri(),
    scope: "timelapse:read",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${apiUrl()}/auth/authorize?${params}`;
}

// Tokens are encrypted with a key made from the client secret, so a copy of the
// database alone can't read anyone's Lapses. Changing the secret means everyone
// has to connect again.
function encryptionKey(secret: string): Buffer {
  return createHash("sha256").update(`throttle-lapse-token:${secret}`).digest();
}

function encrypt(value: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

function decrypt(value: string, secret: string): string | null {
  try {
    const raw = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), raw.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

/** Trades the code from Lapse for a token and saves it for this user. */
export async function connectLapse(userId: string, code: string, codeVerifier: string): Promise<void> {
  const creds = credentials();
  if (!creds) throw new Error("LAPSE_CLIENT_ID or LAPSE_CLIENT_SECRET is not set");
  const res = await fetch(`${apiUrl()}/auth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: lapseRedirectUri(),
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code_verifier: codeVerifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Lapse token exchange failed: ${res.status}`);
  const token = encrypt(tokenSchema.parse(await res.json()).access_token, creds.clientSecret);

  const db = await getDb();
  await db
    .insert(lapseAccounts)
    .values({ userId, token })
    .onConflictDoUpdate({ target: lapseAccounts.userId, set: { token, connectedAt: new Date() } });
}

export async function lapseStatus(userId: string): Promise<LapseStatus> {
  if (!credentials()) return "off";
  const db = await getDb();
  const [row] = await db
    .select({ userId: lapseAccounts.userId })
    .from(lapseAccounts)
    .where(eq(lapseAccounts.userId, userId))
    .limit(1);
  return row ? "connected" : "disconnected";
}

const pageSchema = z.object({
  ok: z.literal(true),
  data: z.object({
    timelapses: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string(),
        visibility: z.string(),
        createdAt: z.number(),
        duration: z.number().min(0),
        playbackUrl: z.string().nullish(),
        thumbnailUrl: z.string().nullish(),
        blocker: z.string().nullish(),
      }),
    ),
    nextCursor: z.string().nullish(),
  }),
});

/**
 * The user's own finished Lapses, newest first. Null if they need to connect
 * (again). Throws if Lapse can't be reached. Skips ones that are still
 * processing, failed, or were withheld by Lapse staff.
 */
export async function myLapses(userId: string): Promise<LapseInfo[] | null> {
  const creds = credentials();
  if (!creds) return null;
  const db = await getDb();
  const [account] = await db.select().from(lapseAccounts).where(eq(lapseAccounts.userId, userId)).limit(1);
  const token = account && decrypt(account.token, creds.clientSecret);
  if (!token) return null;

  const lapses: LapseInfo[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (cursor) params.set("cursor", cursor);
    const res = await fetch(`${apiUrl()}/timelapse/myPublishedTimelapses?${params}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`Lapse list failed: ${res.status}`);
    const { data } = pageSchema.parse(await res.json());
    for (const t of data.timelapses) {
      if (!t.playbackUrl || t.blocker || !["PUBLIC", "UNLISTED"].includes(t.visibility)) continue;
      lapses.push({
        id: t.id,
        name: t.name.trim().slice(0, 200) || "Untitled Lapse",
        seconds: Math.round(t.duration),
        thumbnailUrl: t.thumbnailUrl?.startsWith("https://") ? t.thumbnailUrl : null,
        recordedAt: new Date(t.createdAt),
      });
    }
    cursor = data.nextCursor;
    if (!cursor) break;
  }
  return lapses;
}

/** Of these Lapses, the ones already on a journal entry (anyone's). */
export async function usedLapseIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const db = await getDb();
  const rows = await db
    .select({ id: logEntryLapses.id })
    .from(logEntryLapses)
    .where(inArray(logEntryLapses.id, ids));
  return new Set(rows.map((r) => r.id));
}
