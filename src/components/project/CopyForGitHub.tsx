"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { parseRepoUrl, repoWebUrl, type RepoRef } from "@/lib/github";

type Target = { href: string; label: string };

type Props = {
  /** What goes on the clipboard. */
  text: string;
  /** The file in the repo it belongs in. */
  file: "JOURNAL.md" | "bom.csv" | "README.md";
  label: string;
  repoUrl: string | null;
  /** What to do with it, once it's copied. */
  note: string;
  disabled?: boolean;
};

/** Where on GitHub to paste the file: its editor, or a new file if it isn't there yet. */
async function githubTarget(ref: RepoRef, file: string): Promise<Target> {
  const repo = repoWebUrl(ref);
  try {
    const res = await fetch(`https://api.github.com/repos/${ref.owner}/${ref.repo}/contents/`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const items: { name: string; type: string; html_url: string }[] = await res.json();
      const found = items.find((i) => i.type === "file" && i.name.toLowerCase() === file.toLowerCase());
      const any = found ?? items.find((i) => i.type === "file" || i.type === "dir");
      // Everything here is in the root, so all of it before the last slash is the branch.
      const path = any && /\/(?:blob|tree)\/(.+)\/([^/]+)$/.exec(any.html_url);
      if (path) {
        const [, branch, name] = path;
        return found
          ? { href: `${repo}/edit/${branch}/${name}`, label: `Open ${file} on GitHub` }
          : { href: `${repo}/new/${branch}?filename=${file}`, label: `Create ${file} on GitHub` };
      }
    }
  } catch {
    // Offline or blocked. The repo page still gets them there.
  }
  return { href: repo, label: "Open your repo on GitHub" };
}

/** A copy button for one of the repo's files, then a link to paste it on GitHub. */
export function CopyForGitHub({ text, file, label, repoUrl, note, disabled }: Props) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const repo = parseRepoUrl(repoUrl);

  async function copy() {
    // Safari only allows this straight from the click, so nothing may be awaited first.
    const written = navigator.clipboard?.writeText(text);
    try {
      if (!written) throw new Error();
      await written;
    } catch {
      setResult("failed");
      return;
    }
    setResult("copied");
    if (repo) setTarget(await githubTarget(repo, file));
  }

  return (
    <div className="min-w-0 space-y-1.5">
      <Button variant="secondary" size="sm" onClick={copy} disabled={disabled}>
        {label}
      </Button>
      <div aria-live="polite" className="max-w-sm text-sm text-hc-muted empty:hidden">
        {!disabled && result === "failed" && <p>Couldn&apos;t copy it. Your browser blocked it.</p>}
        {!disabled && result === "copied" && (
          <>
            <p>Copied. {repo ? note : "Add your GitHub repo to this project first, then paste it in there."}</p>
            {repo && target && (
              <a
                href={target.href}
                target="_blank"
                rel="noopener noreferrer"
                className="break-words text-hc-blue-dark hover:underline"
              >
                {target.label}
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
