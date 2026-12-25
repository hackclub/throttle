"use client";

import { useEffect, useState, useTransition } from "react";
import { linkHackatime, refreshHackatimeTime, unlinkHackatime } from "@/app/(workspace)/projects/actions";
import { Button, buttonClass } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { formatDuration } from "@/lib/format";
import { MAX_HACKATIME_LINKS, type HackatimeLink, type HackatimeStatus } from "@/lib/hackatime-time";

type Props = {
  projectId: string;
  status: HackatimeStatus;
  /** Set when the maker just came back from connecting Hackatime. */
  result?: "connected" | "failed";
  links: HackatimeLink[];
  /** False while it's with a reviewer or closed. */
  canEdit: boolean;
};

/** The Hackatime projects linked to an aircraft, at the top of its page. All of their time counts. */
export function HackatimeLinks({ projectId, status, result, links, canEdit }: Props) {
  const [open, setOpen] = useState(status === "connected" && result === "connected" && links.length === 0);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ connected: boolean; projects: string[] } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  // The page shows the last known time right away, then this brings it up to date.
  const stale = canEdit && status === "connected" && links.length > 0;
  useEffect(() => {
    if (stale) refreshHackatimeTime(projectId).catch(() => {});
  }, [stale, projectId]);

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    fetch("/api/hackatime", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const next = await res.json();
        if (!ignore) setLoaded(next);
      })
      .catch(() => !ignore && setLoadError(true));
    return () => {
      ignore = true;
    };
  }, [open, attempt]);

  if (links.length === 0 && (!canEdit || status === "off")) return null;

  const needsConnect = canEdit && (status === "disconnected" || loaded?.connected === false);

  function run(action: () => Promise<{ error?: string }>) {
    setError(undefined);
    startTransition(async () => {
      const { error: problem } = await action();
      if (problem) return setError(problem);
      setOpen(false);
      setLoaded(null);
    });
  }

  function reload() {
    setLoadError(false);
    setAttempt(attempt + 1);
  }

  return (
    <section id="hackatime" className="mt-4 max-w-2xl scroll-mt-6 rounded-lg border border-line bg-white px-5 py-4">
      <h2 className="text-sm font-medium">Hackatime</h2>
      {links.length === 0 ? (
        <p className="mt-1 text-sm text-hc-muted">
          Wrote code for this? Link its Hackatime project and all of that time counts.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {links.map((link) => (
            <li key={link.name} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{link.name}</span>
              <span className="font-mono text-xs tabular-nums">{formatDuration(link.seconds)}</span>
              {canEdit && link.removable && (
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Unlink ${link.name}`}
                  onClick={() => run(() => unlinkHackatime(projectId, link.name))}
                  className="text-xs text-hc-muted underline hover:text-cherry"
                >
                  unlink
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && status !== "off" && (
        <div className="mt-3 space-y-2">
          {needsConnect ? (
            <div className="flex flex-wrap items-center gap-3">
              {/* A plain link: this leaves the site, so it mustn't be prefetched. */}
              <a
                href={`/api/hackatime/connect?project=${projectId}`}
                className={buttonClass({ variant: "secondary", size: "sm" })}
              >
                Connect Hackatime
              </a>
              {result === "failed" && (
                <p className="text-sm text-cherry">Hackatime didn&apos;t connect. Give it another try.</p>
              )}
            </div>
          ) : !open ? (
            links.length < MAX_HACKATIME_LINKS && (
              <Button variant="secondary" size="sm" disabled={pending} onClick={() => setOpen(true)}>
                {links.length > 0 ? "Link another project" : "Link a Hackatime project"}
              </Button>
            )
          ) : loadError ? (
            <p className="text-sm text-cherry">
              Couldn&apos;t load your Hackatime projects.{" "}
              <button type="button" className="underline" onClick={reload}>
                Try again
              </button>
            </p>
          ) : !loaded ? (
            <p className="text-sm text-hc-muted">Loading your Hackatime projects…</p>
          ) : loaded.projects.length === 0 ? (
            <p className="text-sm text-hc-muted">No Hackatime projects left to link.</p>
          ) : (
            <div className="max-w-xs">
              <Select
                aria-label="Link a Hackatime project"
                value=""
                disabled={pending}
                onChange={(e) => {
                  const name = e.target.value;
                  if (name) run(() => linkHackatime(projectId, name));
                }}
              >
                <option value="">{pending ? "Linking…" : "Pick a project…"}</option>
                {loaded.projects.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {error && <p className="text-sm text-cherry">{error}</p>}
          <p className="text-xs text-hc-muted">
            {links.length > 0 && "This is already counted, so leave it out of your journal hours. "}
            Lapses synced to Hackatime aren&apos;t in it. Attach those to a journal entry.
          </p>
        </div>
      )}
    </section>
  );
}
