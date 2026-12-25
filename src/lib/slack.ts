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
          image_192: z.string().nullish(),
        })
        .optional(),
    })
    .optional(),
});

const cachetSchema = z.object({
  displayName: z.string().nullish(),
  realName: z.string().nullish(),
  imageUrl: z.string().nullish(),
});

export type SlackProfile = {
  /** Display name, or their Slack real name when that's empty. */
  name: string;
  avatarUrl: string | null;
};

/** Both sources name the picture differently. Only https goes on a page. */
function toProfile(
  names: (string | null | undefined)[],
  image: string | null | undefined,
): SlackProfile | null {
  const name = names.map((n) => n?.trim()).find(Boolean);
  return name ? { name, avatarUrl: image?.startsWith("https://") ? image : null } : null;
}

/** Bot token lookup. Needs SLACK_BOT_TOKEN with the users:read scope. */
async function fromSlackApi(slackId: string, token: string): Promise<SlackProfile | null> {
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
    return toProfile([profile?.display_name, profile?.real_name], profile?.image_192);
  } catch (err) {
    console.error("[slack] users.info request failed", err);
    return null;
  }
}

/** Cachet is a public cache of Hack Club Slack profiles, so no token is needed. */
async function fromCachet(slackId: string): Promise<SlackProfile | null> {
  try {
    const res = await fetch(`https://cachet.dunkirk.sh/users/${encodeURIComponent(slackId)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      console.error(`[slack] cachet lookup failed: ${res.status}`);
      return null;
    }
    // 202 means it's still looking them up, and sends "Unknown" with a stand-in picture.
    if (res.status !== 200) return null;
    const parsed = cachetSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    return toProfile([parsed.data.displayName, parsed.data.realName], parsed.data.imageUrl);
  } catch (err) {
    console.error("[slack] cachet request failed", err);
    return null;
  }
}

/**
 * The person's Slack name and picture, or null. Uses SLACK_BOT_TOKEN when
 * it's set, then cachet. Never throws, so a Slack outage can't block sign-in.
 */
export async function slackProfile(slackId: string): Promise<SlackProfile | null> {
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
