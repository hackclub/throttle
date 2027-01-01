import "server-only";
import { appUrl } from "@/lib/auth/hackclub";
import type { helpTickets } from "@/lib/db/schema";
import { getHelpAnswer, type HelpAnswer } from "@/lib/help-answers";
import { escapeSlack, quoteSlack, section, type SlackBlock } from "@/lib/slack-api";

// What the bot says. Nothing here talks to Slack or the database.

export type Ticket = typeof helpTickets.$inferSelect;

/** The question as Slack has it. The text arrives already escaped. */
export type Question = { text: string; files: { name: string; url: string }[] };

export function threadLink(channel: string, ts: string): string {
  return `https://hackclub.slack.com/archives/${channel}/p${ts.replace(".", "")}`;
}

const context = (...lines: string[]): SlackBlock => ({
  type: "context",
  elements: lines.map((text) => ({ type: "mrkdwn", text })),
});

function button(actionId: string, label: string, value: string, primary = false): SlackBlock {
  return {
    type: "button",
    action_id: actionId,
    text: { type: "plain_text", text: label },
    value,
    ...(primary ? { style: "primary" } : {}),
  };
}

const actions = (...elements: SlackBlock[]): SlackBlock => ({ type: "actions", elements });

function answerBlocks(answer: HelpAnswer): SlackBlock[] {
  return [
    section(quoteSlack(answer.text)),
    ...(answer.page ? [section(`<${appUrl()}${answer.page}|read more>`)] : []),
  ];
}

/** An answer a helper asked for with a shortcut. */
export function shortcutAnswer(answer: HelpAnswer): { text: string; blocks: SlackBlock[] } {
  return { text: answer.question, blocks: [section(`*${answer.question}*`), ...answerBlocks(answer)] };
}

/** The bot's one reply in a question's thread, for whatever state the ticket is in. */
export function replyMessage(ticket: Ticket, wait: string | null): { text: string; blocks: SlackBlock[] } {
  const answer = ticket.answerId && !ticket.answerWrong ? getHelpAnswer(ticket.answerId) : undefined;
  const resolved = ticket.status === "resolved";
  const waitLine = wait && !resolved ? [`answers usually take ${wait}`] : [];
  const press = resolved
    ? button("help_thread_reopen", "Reopen", ticket.id)
    : answer
      ? button("help_thread_resolve", "That answers it", ticket.id, true)
      : button("help_thread_resolve", "Mark as resolved", ticket.id);

  if (answer) {
    const intro = `this might answer it: *${answer.question}*`;
    return {
      text: intro,
      blocks: [
        section(intro),
        ...answerBlocks(answer),
        context("picked by AI from our docs, so it might be the wrong one. someone from the team will still check", ...waitLine),
        actions(press),
      ],
    };
  }
  const intro = `heya! someone from the team will be along to help. the <${appUrl()}/docs|docs> might already have your answer`;
  return {
    text: "heya! someone from the team will be along to help",
    blocks: [section(intro), ...(waitLine.length ? [context(...waitLine)] : []), actions(press)],
  };
}

/** Takes the ping out of mentions, so copying a question can't notify anyone. */
function noPings(text: string): string {
  return text
    .replace(/<!(channel|here|everyone)(\|[^>]*)?>/g, "@ $1")
    .replace(/<!subteam\^[^>]*>/g, "@ group")
    .replace(/<@[^>]*>/g, "@ someone");
}

/** Slack rejects a section over 3,000 characters. Cuts without leaving half an entity or link behind. */
function clamp(text: string, max = 2_800): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/<[^>]*$/, "").replace(/&[a-z]*$/, "")}…`;
}

/** The card in the team channel. A null question means it couldn't be fetched again. */
export function cardMessage(
  ticket: Ticket,
  question: Question | null,
  asker: { name: string; avatarUrl: string | null },
  profilePath: string | null,
): { text: string; blocks: SlackBlock[] } {
  const name = escapeSlack(asker.name);
  const body = !question
    ? "_couldn't load the question, open the thread_"
    : question.text.trim()
      ? clamp(
          noPings(question.text)
            .split("\n")
            .map((line) => `> ${line}`)
            .join("\n"),
        )
      : "_no text_";
  const files = (question?.files ?? [])
    .slice(0, 10)
    .map((file) => `<${file.url}|${escapeSlack(file.name).replace(/\|/g, "/").slice(0, 100)}>`);
  const suggested = ticket.answerId
    ? `suggested: ?${ticket.answerId}${ticket.answerWrong ? " (marked wrong)" : ""}`
    : "no suggested answer";
  const status = ticket.status === "claimed" ? `claimed by <@${ticket.claimedBySlackId}>` : ticket.status;
  const links = [
    `<${threadLink(ticket.channelId, ticket.questionTs)}|open thread>`,
    ...(profilePath ? [`<${appUrl()}${profilePath}|Throttle profile>`] : []),
  ];

  return {
    text: `question from ${name}`,
    blocks: [
      {
        type: "context",
        elements: [
          ...(asker.avatarUrl ? [{ type: "image", image_url: asker.avatarUrl, alt_text: "avatar" }] : []),
          // Plain text, so a name can't ping or make a link.
          { type: "plain_text", text: asker.name.slice(0, 150) },
        ],
      },
      // verbatim stops Slack turning a typed @here into a real one.
      { type: "section", text: { type: "mrkdwn", text: body, verbatim: true } },
      ...(files.length ? [section(clamp(`files: ${files.join(", ")}`))] : []),
      context(links.join("  |  "), suggested, `status: ${status}`),
      actions(button("help_claim", "Claim", ticket.id), button("help_resolve", "Resolve", ticket.id, true)),
    ],
  };
}
