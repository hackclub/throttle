import "server-only";
import { z } from "zod";
import type { CommitEvidence } from "@/lib/db/schema";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";

const TIMEOUT_MS = 6000;

const commitsSchema = z.array(z.object({ commit: z.object({ committer: z.object({ date: z.string() }) }) }));

/**
 * How many commits a repo's default branch has in a stretch of time, and when the
 * first and last were. Null when GitHub can't tell us: it's down, the repo is
 * private or gone, or we asked too often (60 times an hour without GITHUB_TOKEN).
 */
export async function fetchCommits(
  repoUrl: string | null,
  { since, until }: { since: Date | null; until: Date },
): Promise<CommitEvidence | null> {
  const repo = parseRepoUrl(repoUrl);
  if (!repo) return null;
  const token = process.env.GITHUB_TOKEN;

  // One commit per page, so the last page's number is how many there are.
  const page = async (n: number) => {
    const query = new URLSearchParams({ per_page: "1", page: String(n), until: until.toISOString() });
    if (since) query.set("since", since.toISOString());
    const res = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}/commits?${query}`, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "throttle",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      // Opening a review and then deciding it shouldn't ask GitHub twice.
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 409) return { dates: [], pages: 0 }; // an empty repo
    if (!res.ok) throw new Error(`GitHub said ${res.status}`);
    const dates = commitsSchema.parse(await res.json()).map((c) => c.commit.committer.date);
    const last = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(res.headers.get("link") ?? "")?.[1];
    return { dates, pages: last ? Number(last) : dates.length };
  };

  try {
    const newest = await page(1);
    const oldest = newest.pages > 1 ? await page(newest.pages) : newest;
    return {
      url: `${repoWebUrl(repo)}/commits`,
      count: newest.pages,
      first: oldest.dates[0] ?? null,
      last: newest.dates[0] ?? null,
    };
  } catch (err) {
    console.warn("[github] couldn't count commits", err instanceof Error ? err.message : err);
    return null;
  }
}
