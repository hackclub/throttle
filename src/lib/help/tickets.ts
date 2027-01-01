import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { helpTickets, users } from "@/lib/db/schema";
import { profileHref } from "@/lib/profiles";
import { slackProfile } from "@/lib/slack";
import { slackCall } from "@/lib/slack-api";
import { helpConfig } from "./config";
import { cardMessage, replyMessage, type Question, type Ticket } from "./messages";
import { pickAnswer } from "./pick-answer";
import { typicalWait } from "./wait";

// Every state change updates with a where on the old state and only carries on
// if a row came back, so two people pressing at once act once.

export async function findTicket(channel: string, questionTs: string): Promise<Ticket | null> {
  const db = await getDb();
  const [ticket] = await db
    .select()
    .from(helpTickets)
    .where(and(eq(helpTickets.channelId, channel), eq(helpTickets.questionTs, questionTs)))
    .limit(1);
  return ticket ?? null;
}

export async function getTicket(id: string): Promise<Ticket | null> {
  const db = await getDb();
  const [ticket] = await db.select().from(helpTickets).where(eq(helpTickets.id, id)).limit(1);
  return ticket ?? null;
}

type SlackMessage = { ts?: string; text?: string; files?: { name?: string; title?: string; permalink?: string }[] };

export function toQuestion(message: SlackMessage): Question {
  return {
    text: message.text ?? "",
    files: (message.files ?? []).flatMap((f) =>
      f.permalink?.startsWith("https://") ? [{ name: f.name || f.title || "file", url: f.permalink }] : [],
    ),
  };
}

/** We don't keep the text, so rebuilding a card means asking Slack for it again. */
async function fetchQuestion(ticket: Ticket): Promise<Question | null> {
  const res = await slackCall(
    "conversations.history",
    { channel: ticket.channelId, latest: ticket.questionTs, oldest: ticket.questionTs, inclusive: true, limit: 1 },
    { form: true },
  );
  if (!res.ok) return null;
  const [message] = (res.data.messages as SlackMessage[] | undefined) ?? [];
  return message?.ts === ticket.questionTs ? toQuestion(message) : null;
}

async function buildCard(ticket: Ticket, question: Question | null) {
  const db = await getDb();
  const [[user], slack] = await Promise.all([
    db.select({ number: users.number }).from(users).where(eq(users.slackId, ticket.askerSlackId)).limit(1),
    slackProfile(ticket.askerSlackId),
  ]);
  return cardMessage(
    ticket,
    question,
    slack ?? { name: "someone", avatarUrl: null },
    user ? profileHref(user.number) : null,
  );
}

function deleteMessage(channel: string, ts: string) {
  return slackCall("chat.delete", { channel, ts });
}

/** Redraws the card of a ticket that's still open. */
async function updateCard(id: string): Promise<void> {
  const config = helpConfig();
  const before = await getTicket(id);
  if (!config || !before?.cardTs || before.status === "resolved") return;
  const question = await fetchQuestion(before);
  // Read again, since fetching takes a moment and someone else may have acted.
  const ticket = await getTicket(id);
  if (!ticket?.cardTs || ticket.status === "resolved") return;
  const card = await buildCard(ticket, question);
  await slackCall("chat.update", { channel: config.ticketsChannel, ts: ticket.cardTs, ...card });
}

async function postCard(id: string, question?: Question): Promise<void> {
  const config = helpConfig();
  const ticket = await getTicket(id);
  if (!config || !ticket || ticket.cardTs || ticket.status === "resolved") return;
  const card = await buildCard(ticket, question ?? (await fetchQuestion(ticket)));
  const posted = await slackCall("chat.postMessage", {
    channel: config.ticketsChannel,
    unfurl_links: false,
    ...card,
  });
  if (!posted.ok) return;
  const cardTs = posted.data.ts as string;
  const db = await getDb();
  const [saved] = await db
    .update(helpTickets)
    .set({ cardTs })
    .where(and(eq(helpTickets.id, id), isNull(helpTickets.cardTs), ne(helpTickets.status, "resolved")))
    .returning();
  // Resolved or deleted while it was being posted.
  if (!saved) await deleteMessage(config.ticketsChannel, cardTs);
  else if (saved.status !== ticket.status || saved.claimedBySlackId !== ticket.claimedBySlackId) await updateCard(id);
}

export async function updateReply(id: string): Promise<void> {
  const wait = await typicalWait();
  const ticket = await getTicket(id);
  if (!ticket?.replyTs) return;
  await slackCall("chat.update", { channel: ticket.channelId, ts: ticket.replyTs, ...replyMessage(ticket, wait) });
}

function react(ticket: Ticket, method: "reactions.add" | "reactions.remove", name: string) {
  return slackCall(method, { channel: ticket.channelId, timestamp: ticket.questionTs, name });
}

export async function openTicket(
  channel: string,
  questionTs: string,
  askerSlackId: string,
  question: Question,
): Promise<void> {
  const db = await getDb();
  // First, so Slack sending the event again can't make a second ticket.
  const [ticket] = await db
    .insert(helpTickets)
    .values({ channelId: channel, questionTs, askerSlackId })
    .onConflictDoNothing()
    .returning();
  if (!ticket) return;

  const [, answerId] = await Promise.all([react(ticket, "reactions.add", "thinking_face"), pickAnswer(question.text)]);
  const [current] = await db.update(helpTickets).set({ answerId }).where(eq(helpTickets.id, ticket.id)).returning();
  if (!current) return;

  const posted = await slackCall("chat.postMessage", {
    channel,
    thread_ts: questionTs,
    unfurl_links: false,
    ...replyMessage(current, await typicalWait()),
  });
  if (posted.ok) {
    const replyTs = posted.data.ts as string;
    const [saved] = await db.update(helpTickets).set({ replyTs }).where(eq(helpTickets.id, ticket.id)).returning();
    // The question was deleted while the reply was being posted.
    if (!saved) {
      await deleteMessage(channel, replyTs);
      return;
    }
    if (saved.status === "resolved" && current.status !== "resolved") await updateReply(ticket.id);
  }
  await postCard(ticket.id, question);
}

export async function claimTicket(id: string, slackId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .update(helpTickets)
    .set({ status: "claimed", claimedBySlackId: slackId, claimedAt: new Date() })
    .where(and(eq(helpTickets.id, id), ne(helpTickets.status, "resolved")))
    .returning();
  if (row) await updateCard(id);
}

/** A helper answered. The first answer is timed, and an unclaimed question becomes theirs. */
export async function noteReply(id: string, slackId: string): Promise<void> {
  const db = await getDb();
  await db
    .update(helpTickets)
    .set({ firstReplyAt: new Date() })
    .where(and(eq(helpTickets.id, id), isNull(helpTickets.firstReplyAt)));
  const [claimed] = await db
    .update(helpTickets)
    .set({ status: "claimed", claimedBySlackId: slackId, claimedAt: new Date() })
    .where(and(eq(helpTickets.id, id), eq(helpTickets.status, "open")))
    .returning();
  if (claimed) await updateCard(id);
}

/** Every way of resolving ends up here. */
export async function resolveTicket(id: string, slackId: string, { fromThreadButton = false } = {}): Promise<void> {
  const config = helpConfig();
  const db = await getDb();
  const [ticket] = await db
    .update(helpTickets)
    .set({ status: "resolved", resolvedBySlackId: slackId, resolvedAt: new Date() })
    .where(and(eq(helpTickets.id, id), ne(helpTickets.status, "resolved")))
    .returning();
  if (!config || !ticket) return;

  const { cardTs } = ticket;
  if (cardTs) {
    await db.update(helpTickets).set({ cardTs: null }).where(and(eq(helpTickets.id, id), eq(helpTickets.cardTs, cardTs)));
    await deleteMessage(config.ticketsChannel, cardTs);
  }
  await react(ticket, "reactions.remove", "thinking_face");
  await react(ticket, "reactions.add", "white_check_mark");
  await updateReply(id);
  // Someone who just pressed their own button doesn't need telling.
  if (fromThreadButton && slackId === ticket.askerSlackId) return;
  await slackCall("chat.postMessage", {
    channel: ticket.channelId,
    thread_ts: ticket.questionTs,
    text: `<@${slackId}> marked this as resolved. if you have another question, make a new post in <#${ticket.channelId}>`,
  });
}

export async function reopenTicket(id: string): Promise<void> {
  const db = await getDb();
  const [ticket] = await db
    .update(helpTickets)
    .set({
      status: "open",
      claimedBySlackId: null,
      claimedAt: null,
      resolvedBySlackId: null,
      resolvedAt: null,
      cardTs: null,
    })
    .where(and(eq(helpTickets.id, id), eq(helpTickets.status, "resolved")))
    .returning();
  if (!ticket) return;
  await postCard(id);
  await react(ticket, "reactions.remove", "white_check_mark");
  await react(ticket, "reactions.add", "thinking_face");
  await updateReply(id);
}

/** The question was deleted, so everything the bot made for it goes too. */
export async function dropTicket(channel: string, questionTs: string): Promise<void> {
  const config = helpConfig();
  const db = await getDb();
  const [ticket] = await db
    .delete(helpTickets)
    .where(and(eq(helpTickets.channelId, channel), eq(helpTickets.questionTs, questionTs)))
    .returning();
  if (!config || !ticket) return;
  if (ticket.cardTs) await deleteMessage(config.ticketsChannel, ticket.cardTs);
  if (ticket.replyTs) await deleteMessage(channel, ticket.replyTs);
}
