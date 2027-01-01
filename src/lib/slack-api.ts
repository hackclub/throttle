import "server-only";

export type SlackResult = { ok: true; data: Record<string, unknown> } | { ok: false; error: string };

/** SLACK_API_URL points tests at a fake Slack. */
export function slackApiUrl(): string {
  return process.env.SLACK_API_URL || "https://slack.com/api";
}

const MAX_ATTEMPTS = 3;
const MAX_WAIT_SECONDS = 30;

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * Calls a Slack Web API method as the bot. Never throws. Waits out rate limits
 * and retries when Slack is down, but not after a timeout: the message may have
 * gone through, and posting it twice is worse. Slack's read methods don't take
 * JSON, so pass form for those.
 */
export async function slackCall(
  method: string,
  body: Record<string, unknown>,
  { form = false }: { form?: boolean } = {},
): Promise<SlackResult> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) return { ok: false, error: "not_configured" };

  let error = "unknown";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`${slackApiUrl()}/${method}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": form ? "application/x-www-form-urlencoded" : "application/json; charset=utf-8",
        },
        body: form
          ? new URLSearchParams(Object.entries(body).map(([key, value]) => [key, String(value)])).toString()
          : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 429 || res.status >= 500) {
        error = `http_${res.status}`;
        if (attempt < MAX_ATTEMPTS) {
          const asked = Number(res.headers.get("retry-after")) || attempt;
          await wait(Math.min(asked, MAX_WAIT_SECONDS));
        }
        continue;
      }
      const data = (await res.json()) as Record<string, unknown> & { ok?: boolean; error?: string };
      if (data.ok) return { ok: true, data };
      error = data.error ?? "unknown";
      break;
    } catch (err) {
      error = err instanceof Error && err.name === "TimeoutError" ? "timeout" : "request_failed";
      break;
    }
  }
  console.error(`[slack] ${method} failed: ${error}`);
  return { ok: false, error };
}

/** Escapes text people typed, so it can't ping a channel or fake a link. */
export function escapeSlack(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Slack rejects a section over 3,000 characters. Cuts without leaving half an entity or link behind. */
function clampSlack(text: string, max = 2_800): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/<[^>]*$/, "").replace(/&[a-z]*$/, "")}…`;
}

export function quoteSlack(text: string): string {
  return clampSlack(
    escapeSlack(text)
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n"),
  );
}

export type SlackBlock = Record<string, unknown>;

export function section(text: string): SlackBlock {
  return { type: "section", text: { type: "mrkdwn", text } };
}
