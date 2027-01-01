import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Slack's payloads are far smaller than this, even with a very long message.
const MAX_BYTES = 1_000_000;
const MAX_AGE_SECONDS = 5 * 60;

/** Reads the body, giving up once it's too big instead of holding all of it. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** The raw body if Slack really sent it, otherwise the response to send back. */
export async function readSlackRequest(request: Request): Promise<string | Response> {
  const secret = process.env.SLACK_SIGNING_SECRET;
  const timestamp = request.headers.get("x-slack-request-timestamp") ?? "";
  const signature = request.headers.get("x-slack-signature") ?? "";
  const refused = new Response("Unauthorized", { status: 401 });
  // Old requests are refused, so a captured one can't be replayed later.
  if (!secret || !/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) {
    return refused;
  }
  const body = await readBody(request);
  if (body === null) return new Response("Too large", { status: 413 });
  const expected = Buffer.from(`v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex")}`);
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? body : refused;
}
