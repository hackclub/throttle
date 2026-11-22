import "server-only";
import { eq, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users, type User } from "@/lib/db/schema";
import { slackDisplayName } from "@/lib/slack";

type Role = User["role"];

export type SignInProfile = {
  email: string;
  /** Legal name. */
  name?: string | null;
  /** Hack Club Auth `nickname` claim. */
  nickname?: string | null;
  /** Hack Club Auth `given_name` claim. */
  givenName?: string | null;
  /** Forces the display name (dev shortcut only). Otherwise pickDisplayName decides. */
  displayName?: string | null;
  hcaId?: string | null;
  slackId?: string | null;
  avatarUrl?: string | null;
  /** Forces a role (dev shortcut only). Otherwise env lists decide. */
  role?: Role;
};

function emailList(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Role granted by REVIEWER_EMAILS / ADMIN_EMAILS, or null to keep the current one. */
export function roleFromEnv(email: string): Role | null {
  const e = email.toLowerCase();
  if (emailList(process.env.ADMIN_EMAILS).has(e)) return "admin";
  if (emailList(process.env.REVIEWER_EMAILS).has(e)) return "reviewer";
  return null;
}

async function findUser(by: SQL): Promise<User | undefined> {
  const db = await getDb();
  const [user] = await db.select().from(users).where(by).limit(1);
  return user;
}

/**
 * What to call someone: Slack display name, then the HCA nickname, then
 * given_name, then the first word of their legal name, then the part of
 * their email before the @.
 */
async function pickDisplayName(
  profile: SignInProfile,
  email: string,
  existing: User | undefined,
): Promise<string> {
  const forced = profile.displayName?.trim();
  if (forced) return forced;

  const slackId = profile.slackId || existing?.slackId;
  const slack = slackId ? await slackDisplayName(slackId) : null;
  const legal = profile.name?.trim() || existing?.name.trim() || "";

  return (
    slack?.trim() ||
    profile.nickname?.trim() ||
    profile.givenName?.trim() ||
    legal.split(/\s+/)[0] ||
    email.split("@")[0]
  );
}

/** Called on every sign-in: matches by Hack Club id first, then by email. */
export async function upsertUser(profile: SignInProfile): Promise<User> {
  const email = profile.email.trim().toLowerCase();
  const role = profile.role ?? roleFromEnv(email);
  const db = await getDb();

  const byHca = profile.hcaId
    ? await findUser(eq(users.hcaId, profile.hcaId))
    : undefined;
  const existing = byHca ?? (await findUser(eq(users.email, email)));
  const displayName = await pickDisplayName(profile, email, existing);

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        displayName,
        // Only overwrite with values the provider actually sent.
        ...(profile.name ? { name: profile.name } : {}),
        ...(profile.hcaId ? { hcaId: profile.hcaId } : {}),
        ...(profile.slackId ? { slackId: profile.slackId } : {}),
        ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
        ...(role ? { role } : {}),
      })
      .where(eq(users.id, existing.id))
      .returning();
    return updated;
  }

  const values = {
    email,
    name: profile.name || email.split("@")[0],
    displayName,
    hcaId: profile.hcaId ?? null,
    slackId: profile.slackId ?? null,
    avatarUrl: profile.avatarUrl ?? null,
    role: role ?? "maker",
  };
  // Two first-time sign-ins racing on the same email both end up with one row.
  const [created] = await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.email, set: { email } })
    .returning();
  return created;
}
