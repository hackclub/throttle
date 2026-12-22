"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { addLogEntry } from "@/app/(workspace)/projects/actions";
import {
  MAX_PHOTOS,
  MIN_BODY_CHARS,
  MIN_ENTRY_MINUTES,
  MINUTE_STEPS,
  type LogEntryState,
} from "@/app/(workspace)/projects/form-state";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea, describedBy } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import { LapsePicker } from "@/components/project/LapsePicker";
import { formatDuration } from "@/lib/format";
import { lapseMinutes, type EntryWithLapses, type LapseInfo, type LapseStatus } from "@/lib/lapse-time";
import type { LogPhase } from "@/lib/status";
import { checkFile, uploadFile } from "@/lib/upload-client";
import { formatHoursExact } from "@/lib/tiers";

const initial: LogEntryState = {};

type Props = {
  projectId: string;
  phase: LogPhase;
  lapse: LapseStatus;
  /** Set when the maker just came back from connecting Lapse. */
  lapseResult?: "connected" | "failed";
};

const draftKey = (projectId: string) => `throttle-draft-${projectId}`;

export function FlightLogComposer({ projectId, phase, lapse, lapseResult }: Props) {
  const [state, formAction, pending] = useActionState(addLogEntry, initial);
  const anchor = useRef<HTMLDivElement>(null);

  // The composer streams in after navigation, so the browser's own #log jump
  // can miss it. Scroll once it's actually on the page.
  useEffect(() => {
    if (window.location.hash === "#log") anchor.current?.scrollIntoView({ block: "start" });
  }, []);

  // A new savedId remounts the fields, which clears them after a successful save.
  return (
    <div id="log" ref={anchor} className="scroll-mt-6">
      <ComposerForm
        key={state.savedId ?? "new"}
        projectId={projectId}
        phase={phase}
        lapse={lapse}
        lapseResult={state.savedId ? undefined : lapseResult}
        state={state}
        formAction={formAction}
        pending={pending}
      />
    </div>
  );
}

function sameFile(a: File, b: File) {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
}

export function ComposerForm({
  entry,
  onCancel,
  projectId,
  phase,
  lapse,
  lapseResult,
  state,
  formAction,
  pending,
}: Props & {
  entry?: Pick<EntryWithLapses, "id" | "minutes" | "body" | "photos" | "lapses">;
  onCancel?: () => void;
  state: LogEntryState;
  formAction: (data: FormData) => void;
  pending: boolean;
}) {
  const [lapses, setLapses] = useState<LapseInfo[]>(entry?.lapses ?? []);
  // The time fields hold what isn't covered by a Lapse.
  const untracked = entry ? entry.minutes - lapseMinutes(entry.lapses) : null;
  const [typedHours, setHours] = useState(untracked === null ? null : String(Math.floor(untracked / 60)));
  const [minutes, setMinutes] = useState(String((untracked ?? 0) % 60));
  // A new entry suggests 1 h, until a Lapse fills in the time.
  const hours = typedHours ?? (lapses.length > 0 ? "0" : "1");
  const [body, setBody] = useState(entry?.body ?? "");
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [existing, setExisting] = useState(entry?.photos ?? []);
  const prefix = entry ? `log-${entry.id}` : "log";
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Files already uploaded, so a bounced submit doesn't upload them twice.
  const uploaded = useRef(new Map<File, string>());

  const fe = state.fieldErrors ?? {};
  const tracked = lapseMinutes(lapses);
  const total = tracked + (Number(hours) || 0) * 60 + Number(minutes);
  const timeOk = total >= MIN_ENTRY_MINUTES;
  const bodyLen = body.trim().length;
  const photoCount = existing.length + files.length;
  const tooManyFiles = photoCount > MAX_PHOTOS;
  const busy = pending || uploading !== null;

  // Connecting Lapse leaves the page. Bring back the notes afterwards.
  useEffect(() => {
    if (entry || !lapseResult) return;
    const draft = sessionStorage.getItem(draftKey(projectId));
    if (!draft) return;
    sessionStorage.removeItem(draftKey(projectId));
    startTransition(() => setBody((typed) => typed || draft));
  }, [entry, lapseResult, projectId]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || tooManyFiles) return;
    // The file input has no name, so only URLs end up in the form data.
    const data = new FormData(e.currentTarget);
    setUploadError(null);

    const urls = [...existing];
    const todo = files.filter((f) => !uploaded.current.has(f));
    setUploading({ done: 0, total: todo.length });
    try {
      let done = 0;
      for (const file of files) {
        let url = uploaded.current.get(file);
        if (!url) {
          url = await uploadFile(file, "photo");
          uploaded.current.set(file, url);
          setUploading({ done: ++done, total: todo.length });
        }
        urls.push(url);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "A photo didn't upload. Give it another try.");
      return;
    } finally {
      setUploading(null);
    }

    for (const url of urls) data.append("photos", url);
    startTransition(() => formAction(data));
  }

  const timeError = fe.time;
  const photosError =
    uploadError ??
    (tooManyFiles ? `That's too many photos. ${MAX_PHOTOS} per entry, max.` : undefined) ??
    fe.photos;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-5 rounded-lg border border-line bg-white px-5 py-5"
    >
      <input type="hidden" name="projectId" value={projectId} />

      {entry && <input type="hidden" name="entryId" value={entry.id} />}

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">{entry ? "Edit journal entry" : "Log a session"}</h2>
        <span className="rounded-md border border-line px-2 py-0.5 text-xs text-hc-muted">
          {phase === "design" ? "Design" : "Build"}
        </span>
      </div>

      <LapsePicker
        projectId={projectId}
        status={lapse}
        result={lapseResult}
        attached={entry?.lapses ?? []}
        selected={lapses}
        onChange={setLapses}
        onLeave={entry ? undefined : () => sessionStorage.setItem(draftKey(projectId), body)}
        disabled={busy}
        error={fe.lapses}
      />

      <Field
        label={lapses.length > 0 ? "Extra time without a Lapse" : "Time spent"}
        htmlFor={`${prefix}-hours`}
        hint={
          <span className="font-mono tabular-nums">
            = {formatHoursExact(total / 60)}
            {lapses.length > 0 && ` in total, ${formatDuration(tracked * 60)} from Lapses`}
            {!timeOk && ` · Log at least ${MIN_ENTRY_MINUTES} minutes.`}
          </span>
        }
        error={timeError}
      >
        <div className="flex items-center gap-2">
          <Input
            id={`${prefix}-hours`}
            name="hours"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="w-20 font-mono tabular-nums"
            invalid={!!timeError}
            aria-describedby={describedBy(`${prefix}-hours`, { hint: true, error: timeError })}
          />
          <span className="font-mono text-sm text-hc-muted">h</span>
          <div className="w-24">
            <Select
              name="minutes"
              aria-label="Minutes"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="font-mono tabular-nums"
            >
              {MINUTE_STEPS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <span className="font-mono text-sm text-hc-muted">min</span>
        </div>
      </Field>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${prefix}-body`} className="text-sm font-medium">
            Notes
          </label>
          <div className="flex gap-1" role="tablist" aria-label="Notes mode">
            {(["write", "preview"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cx(
                  "rounded-md px-2 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40",
                  mode === m ? "bg-mist text-hc-dark" : "text-hc-muted hover:text-hc-dark",
                )}
              >
                {m === "write" ? "Write" : "Preview"}
              </button>
            ))}
          </div>
        </div>
        {/* Stays mounted in preview so it's still part of the form data. */}
        <div hidden={mode === "preview"}>
          <Textarea
            id={`${prefix}-body`}
            name="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={"What did you work on, and what broke?\n\nMarkdown works: **bold**, lists, `code`, links."}
            className="min-h-40"
            invalid={!!fe.body}
            aria-describedby={describedBy(`${prefix}-body`, { hint: true, error: fe.body })}
          />
        </div>
        {mode === "preview" && (
          <div className="min-h-40 rounded-lg border border-line px-3 py-2">
            {body.trim() ? (
              <Markdown>{body}</Markdown>
            ) : (
              <p className="text-sm text-hc-muted">Write something first, then you can preview it.</p>
            )}
          </div>
        )}
        <p id={`${prefix}-body-hint`} className="font-mono text-xs tabular-nums text-hc-muted">
          <span className={bodyLen >= MIN_BODY_CHARS ? "text-hc-dark" : undefined}>{bodyLen}</span>{" "}
          / {MIN_BODY_CHARS} characters minimum
        </p>
        {fe.body && (
          <p id={`${prefix}-body-error`} className="text-sm text-cherry">
            {fe.body}
          </p>
        )}
      </div>

      <Field
        label="Photos"
        htmlFor={`${prefix}-photos`}
        hint="Photos you took of your own build. No AI-generated images."
        error={photosError}
      >
        <input
          id={`${prefix}-photos`}
          type="file"
          multiple
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            // Each pick adds to the list, so photos can be chosen one at a time.
            const picked = Array.from(e.target.files ?? []);
            const next = [
              ...files,
              ...picked.filter((f) => !files.some((x) => sameFile(x, f))),
            ];
            // Cleared so picking the same photo again after removing it still fires.
            e.target.value = "";
            setFiles(next);
            setUploadError(next.map((f) => checkFile(f, "photo")).find(Boolean) ?? null);
          }}
          aria-invalid={photosError ? true : undefined}
          aria-describedby={describedBy(`${prefix}-photos`, { hint: true, error: photosError })}
          className={cx(
            // The list below shows what's picked; the input's own "No file chosen" would be wrong.
            "block w-full text-sm text-transparent",
            "file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-hc-dark hover:file:bg-mist",
          )}
        />
        {existing.length > 0 && (
          <ul className="space-y-1 text-xs">
            {existing.map((url, i) => (
              <li key={url} className="flex items-center gap-2">
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-hc-blue-dark hover:underline">
                  View photo {i + 1}
                </a>
                <button type="button" disabled={busy} aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setExisting(existing.filter((photo) => photo !== url))}
                  className="text-hc-muted underline hover:text-cherry">
                  remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {files.length > 0 && (
          <ul className="space-y-0.5 font-mono text-xs text-hc-dark/80">
            {files.map((file, i) => (
              <li key={`${i}-${file.name}`} className="flex items-center gap-2">
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const next = files.filter((f) => f !== file);
                    setFiles(next);
                    setUploadError(next.map((f) => checkFile(f, "photo")).find(Boolean) ?? null);
                  }}
                  aria-label={`Remove ${file.name}`}
                  className="shrink-0 rounded text-hc-muted underline hover:text-cherry focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40 disabled:opacity-50"
                >
                  remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="font-mono text-xs text-hc-muted">
          {photoCount} / {MAX_PHOTOS} · you need at least 1
        </p>
      </Field>

      {state.error && <p className="text-sm text-cherry">{state.error}</p>}

      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>}
        <Button type="submit" disabled={busy || tooManyFiles}>
          {uploading && uploading.total > 0
            ? `Uploading ${Math.min(uploading.done + 1, uploading.total)}/${uploading.total}…`
            : busy
              ? "Saving…"
              : entry ? "Save" : "Add entry"}
        </Button>
      </div>
    </form>
  );
}
