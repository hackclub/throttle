import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { seal, unseal } from "@/lib/auth/crypto";
import { getDiscovery, hackClubCredentials, issuer } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { hcaDetailsAccess, type User } from "@/lib/db/schema";

// Hack Club needs a birthday and address with every approved project. Makers
// share them when they sign in. We keep the permission
// (an encrypted token), not the details: those are read when they're needed and
// must never go in a log, a URL or a Slack message, or be shown to reviewers.

export const DETAILS_SCOPE = "birthdate address";
export const ADDRESSES_URL = `${issuer()}/addresses`;

const TIMEOUT_MS = 10_000;

/**
 * Hack Club has to give our app both scopes first. Without them, nobody can sign
 * in. Turning this on signs everyone out, so they come back through a sign-in
 * that asks (see getCurrentUser).
 */
export function detailsEnabled(): boolean {
  return process.env.HCA_DETAILS === "true";
}

const addressSchema = z.object({
  line_1: z.string().nullish(),
  line_2: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  postal_code: z.string().nullish(),
  country: z.string().nullish(),
  primary: z.boolean().nullish(),
});

const meSchema = z.object({
  identity: z.object({
    id: z.string(),
    first_name: z.string().nullish(),
    last_name: z.string().nullish(),
    birthday: z.string().nullish(),
    addresses: z.array(addressSchema).nullish(),
  }),
});

const claimsSchema = z.object({ birthdate: z.string().nullish() });

export type HackClubDetails = {
  /** Null when Hack Club didn't send both. */
  name: { first: string; last: string } | null;
  /** YYYY-MM-DD */
  birthday: string;
  address: {
    line1: string;
    line2: string;
    city: string;
    region: string;
    postalCode: string;
    /** As Hack Club stores it, a code like "SG". */
    country: string;
  };
};

type Lookup =
  | { status: "shared"; details: HackClubDetails }
  | { status: "no_address" }
  /** Never shared, or the permission expired or was taken back. */
  | { status: "not_shared" };

async function getJson(url: string, token: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error(`Hack Club Auth returned HTTP ${res.status}`);
  return res.json();
}

/** Throws if Hack Club Auth can't be reached, or the token is for someone else. */
async function lookUp(hcaId: string | null, token: string): Promise<Lookup> {
  const { userinfo_endpoint } = await getDiscovery();
  const [me, claims] = await Promise.all([
    getJson(`${issuer()}/api/v1/me`, token),
    getJson(userinfo_endpoint, token),
  ]);
  if (!me || !claims) return { status: "not_shared" };

  const parsedMe = meSchema.safeParse(me);
  const parsedClaims = claimsSchema.safeParse(claims);
  // Not the zod error: it can quote what it was given.
  if (!parsedMe.success || !parsedClaims.success) throw new Error("Hack Club Auth sent details we couldn't read");
  const { identity } = parsedMe.data;
  if (identity.id !== hcaId) throw new Error("Signed in to a different Hack Club account");

  const birthday = parsedClaims.data.birthdate || identity.birthday;
  if (!birthday) return { status: "not_shared" };

  const saved = identity.addresses?.find((a) => a.primary) ?? identity.addresses?.[0];
  if (!saved?.line_1 || !saved.city || !saved.country) return { status: "no_address" };
  return {
    status: "shared",
    details: {
      name:
        identity.first_name && identity.last_name
          ? { first: identity.first_name, last: identity.last_name }
          : null,
      birthday,
      address: {
        line1: saved.line_1,
        line2: saved.line_2 ?? "",
        city: saved.city,
        region: saved.state ?? "",
        postalCode: saved.postal_code ?? "",
        country: saved.country,
      },
    },
  };
}

// Changing the client secret means everyone has to share again.
const PURPOSE = "throttle-hca-details";

/** Keeps a token that can read this user's details. Throws if it can't. */
export async function saveDetailsAccess(
  user: Pick<User, "id" | "hcaId">,
  accessToken: string,
): Promise<void> {
  const found = await lookUp(user.hcaId, accessToken);
  if (found.status === "not_shared") throw new Error("Hack Club Auth didn't share a birthday");

  const token = seal(accessToken, PURPOSE, hackClubCredentials().clientSecret);
  const db = await getDb();
  await db
    .insert(hcaDetailsAccess)
    .values({ userId: user.id, token })
    .onConflictDoUpdate({ target: hcaDetailsAccess.userId, set: { token, sharedAt: new Date() } });
}

/** Reads someone's birthday and address from Hack Club. Throws if it can't be reached. */
export async function fetchDetails(user: Pick<User, "id" | "hcaId">): Promise<Lookup> {
  const db = await getDb();
  const [row] = await db.select().from(hcaDetailsAccess).where(eq(hcaDetailsAccess.userId, user.id)).limit(1);
  const token = row && unseal(row.token, PURPOSE, hackClubCredentials().clientSecret);
  return token ? lookUp(user.hcaId, token) : { status: "not_shared" };
}

/** "off" until Hack Club gives us the scopes. "unknown" when they can't be reached. */
export type DetailsStatus = Lookup["status"] | "off" | "unknown";

export async function detailsStatus(user: Pick<User, "id" | "hcaId">): Promise<DetailsStatus> {
  if (!detailsEnabled()) return "off";
  // Dev logins have no Hack Club account to share from.
  if (process.env.NODE_ENV === "development" && !user.hcaId) return "off";
  try {
    return (await fetchDetails(user)).status;
  } catch (err) {
    console.error("[details] couldn't check Hack Club details", err);
    return "unknown";
  }
}

/** Why someone can't submit yet, or null if they can. */
export function detailsMessage(status: DetailsStatus): string | null {
  switch (status) {
    case "not_shared":
      return "Sign in again to share your birthday and address first.";
    case "no_address":
      return "Add an address to your Hack Club account first.";
    case "unknown":
      return "We couldn't check your details with Hack Club just now. Try again in a minute.";
    default:
      return null;
  }
}
