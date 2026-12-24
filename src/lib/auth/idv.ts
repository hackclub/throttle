import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { users, type IdvStatus, type User } from "@/lib/db/schema";
import { issuer } from "./hackclub";

// Where people check and finish their verification.
export const IDV_URL = `${issuer()}/verifications/status`;

const responseSchema = z.object({
  result: z.enum(["verified_eligible", "verified_but_over_18", "pending", "needs_submission", "rejected", "not_found"]),
});

export async function fetchIdvStatus(user: Pick<User, "hcaId" | "email">): Promise<IdvStatus | null> {
  try {
    const url = new URL(`${issuer()}/api/external/check`);
    if (user.hcaId) url.searchParams.set("idv_id", user.hcaId);
    else url.searchParams.set("email", user.email);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) {
      console.error(`[idv] Check returned HTTP ${response.status}`);
      return null;
    }
    const { result } = responseSchema.parse(await response.json());
    if (result === "verified_eligible") return "verified";
    if (result === "verified_but_over_18") return "over_18";
    return result;
  } catch {
    console.error("[idv] Could not read verification status");
    return null;
  }
}

export type IdvCheck = { status: IdvStatus | null; fresh: boolean };

export async function refreshIdv(user: User): Promise<IdvCheck> {
  if (process.env.NODE_ENV === "development" && !user.hcaId) {
    return { status: user.idvStatus, fresh: true };
  }
  const status = await fetchIdvStatus(user);
  if (!status) return { status: user.idvStatus, fresh: false };

  const db = await getDb();
  await db.update(users).set({ idvStatus: status, idvCheckedAt: new Date() }).where(eq(users.id, user.id));
  return { status, fresh: true };
}

export function isIdvVerified(status: IdvStatus | null) {
  return status === "verified";
}

export function idvMessage(status: IdvStatus | null, fresh: boolean, doing: "submit" | "order" = "submit") {
  if (!fresh && !isIdvVerified(status)) {
    return "We couldn't check your ID verification with Hack Club just now. Try again in a minute.";
  }
  switch (status) {
    case "pending":
      return `Your ID verification is still being reviewed. You can ${doing} once it's approved.`;
    case "rejected":
      return "Hack Club couldn't verify your ID. Ask in #identity-help on Slack if you think that's a mistake.";
    case "over_18":
      return "Hack Club says your account isn't eligible for YSWS programs right now. You need to be 18 or under. Ask in #identity-help on Slack if you think that's a mistake.";
    case "not_found":
      return "We couldn't find your Hack Club account. Sign out and sign in again with Hack Club.";
    case "verified":
      return "";
    default:
      return `Verify your ID with Hack Club before you ${doing}. It only takes a few minutes.`;
  }
}
