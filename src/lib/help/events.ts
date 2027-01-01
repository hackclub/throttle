import "server-only";
import { z } from "zod";
import { isHelper } from "./helpers";
import { runShortcut, shortcutIn } from "./shortcuts";
import { dropTicket, findTicket, noteReply, openTicket, toQuestion } from "./tickets";

export const messageEventSchema = z.object({
  type: z.literal("message"),
  channel: z.string(),
  subtype: z.string().optional(),
  user: z.string().optional(),
  bot_id: z.string().optional(),
  text: z.string().optional(),
  // Deletions and edits have their own ts, not the message's.
  ts: z.string(),
  thread_ts: z.string().optional(),
  deleted_ts: z.string().optional(),
  message: z.object({ ts: z.string(), subtype: z.string().optional() }).optional(),
  files: z
    .array(z.object({ name: z.string().nullish(), title: z.string().nullish(), permalink: z.string().nullish() }))
    .optional(),
});

type MessageEvent = z.infer<typeof messageEventSchema>;

const TYPED_SUBTYPES = [undefined, "file_share", "me_message"];

export async function handleMessage(event: MessageEvent, helpChannel: string): Promise<void> {
  if (event.channel !== helpChannel) return;
  if (event.subtype === "message_deleted") {
    if (event.deleted_ts) await dropTicket(event.channel, event.deleted_ts);
    return;
  }
  // A message with replies isn't removed when deleted. Slack leaves a "tombstone".
  if (event.subtype === "message_changed") {
    if (event.message?.subtype === "tombstone") await dropTicket(event.channel, event.message.ts);
    return;
  }
  const { user, ts, thread_ts: threadTs, subtype } = event;
  if (event.bot_id || !user) return;

  if (!threadTs || threadTs === ts) {
    if (!TYPED_SUBTYPES.includes(subtype)) return;
    const files = event.files?.map((f) => ({
      name: f.name ?? undefined,
      title: f.title ?? undefined,
      permalink: f.permalink ?? undefined,
    }));
    await openTicket(event.channel, ts, user, toQuestion({ text: event.text, files }));
    return;
  }

  if (!TYPED_SUBTYPES.includes(subtype) && subtype !== "thread_broadcast") return;
  const ticket = await findTicket(event.channel, threadTs);
  if (!ticket) return;
  const shortcut = shortcutIn(event.text ?? "");
  if (shortcut) await runShortcut(shortcut, ticket, user);
  else if (user !== ticket.askerSlackId && (await isHelper(user))) await noteReply(ticket.id, user);
}
