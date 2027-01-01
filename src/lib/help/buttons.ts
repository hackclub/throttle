import "server-only";
import { z } from "zod";
import { isHelper } from "./helpers";
import { claimTicket, getTicket, reopenTicket, resolveTicket } from "./tickets";

export const buttonPressSchema = z.object({
  type: z.literal("block_actions"),
  user: z.object({ id: z.string() }),
  response_url: z.string().optional(),
  actions: z.array(z.object({ action_id: z.string(), value: z.string().optional() })).min(1),
});

type ButtonPress = z.infer<typeof buttonPressSchema>;

/** Only Slack's own hook URLs, or the fake Slack in tests. */
function isSlackHook(url: string): boolean {
  try {
    const { protocol, hostname, origin } = new URL(url);
    if (protocol === "https:" && hostname === "hooks.slack.com") return true;
    const test = process.env.SLACK_API_URL;
    return Boolean(test) && origin === new URL(test!).origin;
  } catch {
    return false;
  }
}

/** A message only the person who pressed can see. */
async function tellPresser(responseUrl: string | undefined, threadTs: string, text: string): Promise<void> {
  if (!responseUrl || !isSlackHook(responseUrl)) return;
  const res = await fetch(responseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ response_type: "ephemeral", replace_original: false, thread_ts: threadTs, text }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) console.error(`[help] response_url failed: ${res.status}`);
}

export async function handleButton(press: ButtonPress): Promise<void> {
  const [{ action_id: action, value }] = press.actions;
  const userId = press.user.id;
  if (!value) return;

  // The card buttons are only in the private team channel.
  if (action === "help_claim") return claimTicket(value, userId);
  if (action === "help_resolve") return resolveTicket(value, userId);
  if (action !== "help_thread_resolve" && action !== "help_thread_reopen") return;

  const ticket = await getTicket(value);
  if (!ticket) return;
  if (userId !== ticket.askerSlackId && !(await isHelper(userId))) {
    await tellPresser(press.response_url, ticket.questionTs, "only the person who asked or the team can do that");
    return;
  }
  if (action === "help_thread_reopen") await reopenTicket(ticket.id);
  else await resolveTicket(ticket.id, userId, { fromThreadButton: true });
}
