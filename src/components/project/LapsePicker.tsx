"use client";

import { useEffect, useState } from "react";
import { LapseThumb } from "@/components/project/LapseList";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { formatDate, formatDuration } from "@/lib/format";
import { MAX_LAPSES, type LapseInfo, type LapseStatus } from "@/lib/lapse-time";

type Loaded = { connected: boolean; lapses: LapseInfo[] };

async function loadLapses(): Promise<Loaded> {
  const res = await fetch("/api/lapse", { cache: "no-store" });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return {
    connected: body.connected,
    lapses: body.lapses.map((l: LapseInfo) => ({ ...l, recordedAt: new Date(l.recordedAt) })),
  };
}

type Props = {
  projectId: string;
  status: LapseStatus;
  /** Set when the maker just came back from connecting Lapse. */
  result?: "connected" | "failed";
  /** Lapses already on the entry being edited. */
  attached: LapseInfo[];
  selected: LapseInfo[];
  onChange: (lapses: LapseInfo[]) => void;
  /** Runs before leaving for Lapse, so the form can keep what's typed. */
  onLeave?: () => void;
  disabled: boolean;
  error?: string;
};

export function LapsePicker({
  projectId,
  status,
  result,
  attached,
  selected,
  onChange,
  onLeave,
  disabled,
  error,
}: Props) {
  const [open, setOpen] = useState(status === "connected" && result === "connected");
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    loadLapses()
      .then((next) => !stale && setLoaded(next))
      .catch(() => !stale && setLoadError("Couldn't load your Lapses. Give it another try."));
    return () => {
      stale = true;
    };
  }, [open, attempt]);

  if (status === "off" && attached.length === 0) return null;

  const needsConnect = status === "disconnected" || loaded?.connected === false;
  // Ones on this entry already count as used, so the server leaves them out.
  const options = [...attached, ...(loaded?.lapses ?? []).filter((l) => !attached.some((a) => a.id === l.id))];
  const showList = open || attached.length > 0;

  function toggle(lapse: LapseInfo) {
    onChange(
      selected.some((l) => l.id === lapse.id)
        ? selected.filter((l) => l.id !== lapse.id)
        : [...selected, lapse],
    );
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Lapses</legend>
      <p className="text-sm text-hc-muted">
        Attach timelapses of this session and their time is added for you. Each one can only be used once.
      </p>

      {showList && options.length > 0 && (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {options.map((lapse) => {
            const checked = selected.some((l) => l.id === lapse.id);
            return (
              <li key={lapse.id}>
                <label
                  className={cx(
                    "flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-mist",
                    checked && "bg-mist",
                  )}
                >
                  <input
                    type="checkbox"
                    name="lapses"
                    value={lapse.id}
                    checked={checked}
                    disabled={disabled || (!checked && selected.length >= MAX_LAPSES)}
                    onChange={() => toggle(lapse)}
                    className="size-4 shrink-0 accent-hc-blue"
                  />
                  <LapseThumb lapse={lapse} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{lapse.name}</span>
                    <span className="block font-mono text-xs text-hc-muted">{formatDate(lapse.recordedAt)}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums">{formatDuration(lapse.seconds)}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {needsConnect ? (
        <div className="flex flex-wrap items-center gap-3">
          {/* A plain link: this leaves the site, so it mustn't be prefetched. */}
          <a
            href={`/api/lapse/connect?project=${projectId}`}
            onClick={onLeave}
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            Connect Lapse
          </a>
          {result === "failed" && (
            <p className="text-sm text-cherry">Lapse didn&apos;t connect. Give it another try.</p>
          )}
        </div>
      ) : status === "connected" && !open ? (
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
          {attached.length > 0 ? "Attach more Lapses" : "Attach Lapses"}
        </Button>
      ) : open && loadError ? (
        <p className="text-sm text-cherry">
          {loadError}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setLoadError(null);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </p>
      ) : open && !loaded ? (
        <p className="text-sm text-hc-muted">Loading your Lapses…</p>
      ) : open && loaded?.lapses.length === 0 ? (
        <p className="text-sm text-hc-muted">
          No unused Lapses. Publish yours on Lapse first (unlisted is fine), then{" "}
          <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>
            check again
          </button>
          .
        </p>
      ) : null}

      {error && <p className="text-sm text-cherry">{error}</p>}
    </fieldset>
  );
}
