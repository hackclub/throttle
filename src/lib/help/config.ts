/** Null unless the bot has everything it needs, so it stays off by default. */
export function helpConfig(): { helpChannel: string; ticketsChannel: string } | null {
  const { SLACK_BOT_TOKEN, SLACK_SIGNING_SECRET, SLACK_HELP_CHANNEL_ID, SLACK_TICKETS_CHANNEL_ID } = process.env;
  if (!SLACK_BOT_TOKEN || !SLACK_SIGNING_SECRET || !SLACK_HELP_CHANNEL_ID || !SLACK_TICKETS_CHANNEL_ID) return null;
  return { helpChannel: SLACK_HELP_CHANNEL_ID, ticketsChannel: SLACK_TICKETS_CHANNEL_ID };
}

/** Logs what broke without the error's details, which could hold what someone typed. */
export function logHelpError(what: string, err: unknown): void {
  console.error(`[help] ${what} failed: ${err instanceof Error ? err.name : "unknown"}`);
}
