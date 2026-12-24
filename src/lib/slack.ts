import "server-only";
import { z } from "zod";
import { slackApiUrl } from "@/lib/slack-api";

const usersInfoSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  user: z
    .object({
      profile: z
        .object({
          display_name: z.string().nullish(),
          real_name: z.string().nullish(),
        })
        .optional(),
    })
    .optional(),
});

const cachetSchema = z.object({
  displayName: z.string().nullish(),
  realName: z.string().nullish(),
});

/** Bot token lookup. Needs SLACK_BOT_TOKEN with the users:read scope. */
async function fromSlackApi(slackId: string, token: string): Promise<string | null> {
  try {
    const url = new URL(`${slackApiUrl()}/users.info`);
    url.searchParams.set("user", slackId);
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      console.error(`[slack] users.info failed: ${res.status}`);
      return null;
    }
    const parsed = usersInfoSchema.safeParse(await res.json());
    if (!parsed.success) {
      console.error("[slack] users.info returned an unexpected shape");
      return null;
    }
    if (!parsed.data.ok) {
      console.error(`[slack] users.info error: ${parsed.data.error ?? "unknown"}`);
      return null;
    }
    const profile = parsed.data.user?.profile;
    return profile?.display_name?.trim() || profile?.real_name?.trim() || null;
  } catch (err) {
    console.error("[slack] users.info request failed", err);
    return null;
  }
}

/** Cachet is a public cache of Hack Club Slack profiles, so no token is needed. */
async function fromCachet(slackId: string): Promise<string | null> {
  try {
    const res = await fetch(`https://cachet.dunkirk.sh/users/${encodeURIComponent(slackId)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      console.error(`[slack] cachet lookup failed: ${res.status}`);
      return null;
    }
    const parsed = cachetSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    return parsed.data.displayName?.trim() || parsed.data.realName?.trim() || null;
  } catch (err) {
    console.error("[slack] cachet request failed", err);
    return null;
  }
}

/**
 * The person's Slack display name (falling back to their Slack real name),
 * or null. Uses SLACK_BOT_TOKEN when it's set, then cachet. Never throws, so
 * a Slack outage can't block sign-in.
 */
export async function slackDisplayName(slackId: string): Promise<string | null> {
  if (!/^[UW][A-Z0-9]+$/.test(slackId)) return null;
  const token = process.env.SLACK_BOT_TOKEN;
  return (token ? await fromSlackApi(slackId, token) : null) ?? (await fromCachet(slackId));
}

const lookupByEmailSchema = z.object({
  ok: z.boolean(),
  user: z.object({ id: z.string() }).optional(),
});

/**
 * Slack user id for an email, or null. Needs SLACK_BOT_TOKEN with the
 * users:read.email scope; without it this always returns null.
 */
export async function slackIdForEmail(email: string): Promise<string | null> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token || !email) return null;
  try {
    const url = new URL(`${slackApiUrl()}/users.lookupByEmail`);
    url.searchParams.set("email", email);
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const parsed = lookupByEmailSchema.safeParse(await res.json());
    return parsed.success && parsed.data.ok ? (parsed.data.user?.id ?? null) : null;
  } catch {
    return null;
  }
}
