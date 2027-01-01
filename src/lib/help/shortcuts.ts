import "server-only";
import { and, eq } from "drizzle-orm";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { helpTickets } from "@/lib/db/schema";
import { HELP_ANSWERS, getHelpAnswer } from "@/lib/help-answers";
import { slackCall } from "@/lib/slack-api";
import { isHelper } from "./helpers";
import { shortcutAnswer, type Ticket } from "./messages";
import { noteReply, reopenTicket, resolveTicket, updateReply } from "./tickets";

const helpText = () =>
  [
    "shortcuts (only you can see this):",
    "`?resolve` close this question",
    "`?reopen` open it again",
    "`?faq` post the docs link",
    "`?wrong` the suggested answer was wrong",
    `post an answer: ${HELP_ANSWERS.map((a) => `\`?${a.id}\``).join(" ")}`,
  ].join("\n");

/** The shortcut a message starts with, or null. "???" and friends are normal messages. */
export function shortcutIn(text: string): string | null {
  const first = text.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (!first.startsWith("?")) return null;
  const name = first.slice(1);
  return ["resolve", "reopen", "faq", "wrong", "help"].includes(name) || getHelpAnswer(name) ? name : null;
}

/** People who aren't allowed to use one get nothing back. */
export async function runShortcut(name: string, ticket: Ticket, slackId: string): Promise<void> {
  const asker = slackId === ticket.askerSlackId;
  const helper = await isHelper(slackId);

  if (name === "resolve" || name === "reopen") {
    if (!asker && !helper) return;
    if (name === "resolve") await resolveTicket(ticket.id, slackId);
    else await reopenTicket(ticket.id);
    return;
  }
  if (!helper) return;

  if (name === "help") {
    await slackCall("chat.postEphemeral", {
      channel: ticket.channelId,
      thread_ts: ticket.questionTs,
      user: slackId,
      text: helpText(),
    });
  } else if (name === "wrong") {
    const db = await getDb();
    const [changed] = await db
      .update(helpTickets)
      .set({ answerWrong: true })
      .where(and(eq(helpTickets.id, ticket.id), eq(helpTickets.answerWrong, false)))
      .returning();
    if (changed?.answerId) await updateReply(ticket.id);
  } else {
    const answer = getHelpAnswer(name);
    const posted = await slackCall("chat.postMessage", {
      channel: ticket.channelId,
      thread_ts: ticket.questionTs,
      unfurl_links: false,
      ...(answer ? shortcutAnswer(answer) : { text: `the <${appUrl()}/docs|docs> might have what you need` }),
    });
    if (posted.ok && !asker) await noteReply(ticket.id, slackId);
  }
}
