import "server-only";
import { z } from "zod";
import type { SourcingProblem } from "./types";

// Hack Club AI, which passes searches on to Exa. Only item names and a country go out.

export class SearchError extends Error {
  constructor(readonly problem: SourcingProblem) {
    super(problem);
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What went wrong, as one of the words the panel knows. */
export function problemOf(err: unknown): SourcingProblem {
  if (err instanceof SearchError) return err.problem;
  const name = err instanceof Error ? err.name : "";
  return name === "TimeoutError" || name === "AbortError" ? "timeout" : "unavailable";
}

async function post(path: string, body: unknown, signal: AbortSignal): Promise<unknown> {
  const base = process.env.HACKCLUB_AI_URL || "https://ai.hackclub.com";
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.HACKCLUB_AI_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal,
    });
    if (res.ok) return res.json();
    if (res.status === 402) throw new SearchError("limit");
    if (res.status !== 429 || attempt > 1) throw new SearchError("unavailable");
    await wait(Math.min(Number(res.headers.get("retry-after")) || 2, 5) * 1000);
  }
}

const searchSchema = z.object({
  results: z.array(
    z.object({
      url: z.string(),
      title: z.string().nullish(),
      text: z.string().nullish(),
      highlights: z.array(z.string()).nullish(),
    }),
  ),
});

export type Result = z.infer<typeof searchSchema>["results"][number];

/** Exa's search, with its own request body. */
export async function webSearch(body: Record<string, unknown>, signal: AbortSignal): Promise<Result[]> {
  const parsed = searchSchema.safeParse(await post("/proxy/v1/exa/search", body, signal));
  if (!parsed.success) throw new SearchError("unavailable");
  return parsed.data.results;
}

const chatSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

/** One chat completion that has to answer with JSON. */
export async function chatJson(body: Record<string, unknown>, signal: AbortSignal): Promise<unknown> {
  const parsed = chatSchema.safeParse(await post("/proxy/v1/chat/completions", body, signal));
  if (!parsed.success) throw new SearchError("unavailable");
  // Some models wrap JSON in a code fence even when told the format.
  const content = parsed.data.choices[0].message.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(content);
  } catch {
    throw new SearchError("unavailable");
  }
}
