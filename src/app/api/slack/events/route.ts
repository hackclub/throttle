import { after } from "next/server";
import { z } from "zod";
import { helpConfig, logHelpError } from "@/lib/help/config";
import { handleMessage, messageEventSchema } from "@/lib/help/events";
import { readSlackRequest } from "@/lib/help/verify";

const payloadSchema = z.object({
  type: z.string(),
  challenge: z.string().optional(),
  event: z.unknown().optional(),
});

/** Slack events for the help bot. Slack wants an answer within 3 seconds, so the work comes after it. */
export async function POST(request: Request): Promise<Response> {
  const body = await readSlackRequest(request);
  if (body instanceof Response) return body;

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const payload = payloadSchema.safeParse(json);
  if (!payload.success) return new Response("Bad request", { status: 400 });
  // Slack checks the URL when the app is set up, maybe before the channels are.
  if (payload.data.type === "url_verification") return Response.json({ challenge: payload.data.challenge });

  const config = helpConfig();
  if (!config) return new Response("The help bot is off", { status: 503 });
  const event = messageEventSchema.safeParse(payload.data.event);
  if (payload.data.type === "event_callback" && event.success) {
    after(() => handleMessage(event.data, config.helpChannel).catch((err) => logHelpError("message event", err)));
  }
  return new Response(null, { status: 200 });
}
