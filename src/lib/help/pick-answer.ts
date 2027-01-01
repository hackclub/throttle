import "server-only";
import { z } from "zod";
import { HELP_ANSWERS, getHelpAnswer } from "@/lib/help-answers";

// Asks Jev (through Hack Club AI) which ready-made answer fits. It only ever
// returns an id, so nothing the AI writes reaches anyone.

const MIN_PROBABILITY = 0.6;
const TIMEOUT_MS = 5_000;
const MIN_TEXT = 8;
const MAX_TEXT = 2_000;

const NONE =
  "None of the others fit. It needs a person, is about something broken, about one person's own project, order, card or account, is a part or technical build question, is just chat, or asks several different things.";

const responseSchema = z.object({
  answers: z.object({
    answer: z.object({ choice: z.string(), probabilities: z.record(z.string(), z.number()) }),
  }),
});

/** Only the words. Mentions and email addresses are personal, so they never leave. */
function forAi(text: string): string {
  return text
    .replace(/<[@!][^>]*>/g, "")
    .replace(/<mailto:[^>]*>/g, "")
    .replace(/<#[^>|]*\|?([^>]*)>/g, "#$1")
    .replace(/<([^>|]*)\|([^>]*)>/g, "$2")
    .replace(/<([^>]*)>/g, "$1")
    .replace(/[^\s<>()]+@[^\s<>()]+\.[^\s<>()]+/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim()
    .slice(0, MAX_TEXT);
}

/** Whether there's enough to go on once mentions, emoji and links are gone. */
function hasRealText(text: string): boolean {
  return (
    text
      .replace(/<[^>]*>/g, "")
      .replace(/:[a-z0-9_+'-]+:/gi, "")
      .replace(/https?:\/\/\S+/g, "")
      .trim().length >= MIN_TEXT
  );
}

/** The id of the answer that fits, or null. Never throws. */
export async function pickAnswer(text: string): Promise<string | null> {
  const key = process.env.HACKCLUB_AI_KEY;
  // Starting with "no ai" opts the question out.
  if (!key || /^no ai\b/i.test(text.trim()) || !hasRealText(text)) return null;
  const url = process.env.HACKCLUB_AI_URL || "https://ai.hackclub.com";
  try {
    const res = await fetch(`${url}/proxy/v1/jev/systemone`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "jev-latest",
        state: forAi(text),
        questions: {
          answer: {
            type: "choice",
            instructions:
              "A teenager asked this in the help channel of Throttle, a program for building things that fly. Which ready-made answer fully answers it?",
            criteria: { ...Object.fromEntries(HELP_ANSWERS.map((a) => [a.id, a.when])), none: NONE },
          },
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`[help] answer picking failed: ${res.status}`);
      return null;
    }
    const parsed = responseSchema.safeParse(await res.json());
    if (!parsed.success) {
      console.error("[help] answer picking returned an unexpected shape");
      return null;
    }
    const { choice, probabilities } = parsed.data.answers.answer;
    return getHelpAnswer(choice) && (probabilities[choice] ?? 0) >= MIN_PROBABILITY ? choice : null;
  } catch (err) {
    const why = err instanceof Error && err.name === "TimeoutError" ? "timeout" : "request_failed";
    console.error(`[help] answer picking failed: ${why}`);
    return null;
  }
}
