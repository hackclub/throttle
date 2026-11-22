import "server-only";
import { z } from "zod";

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

/**
 * The person's Slack display name (falling back to their Slack real name),
 * or null. Needs SLACK_BOT_TOKEN with the users:read scope; without it this
 * always returns null. Never throws, so a Slack outage can't block sign-in.
 */
export async function slackDisplayName(slackId: string): Promise<string | null> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token || !slackId) return null;

  try {
    const url = new URL("https://slack.com/api/users.info");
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
