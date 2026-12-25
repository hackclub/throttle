import { EditableLogEntry } from "./EditableLogEntry";
import { LapseList } from "./LapseList";
import { ScrollToEntry } from "./ScrollToEntry";
import { Markdown } from "@/components/Markdown";
import { formatDate } from "@/lib/format";
import type { EntryWithLapses, LapseStatus } from "@/lib/lapse-time";
import { entryAnchor } from "@/lib/justification";
import { formatHoursExact, minutesToHours } from "@/lib/tiers";

type Props = {
  /** Newest first. */
  entries: EntryWithLapses[];
  /** Entry ids the viewer may delete. */
  deletable: ReadonlySet<string>;
  /** Whether Lapses can be attached when editing. */
  lapse?: LapseStatus;
};

export function FlightLogFeed({ entries, deletable, lapse = "off" }: Props) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-white px-5 py-10 text-center text-sm text-hc-dark/80">
        Nothing logged yet. Your first entry can be as small as a sketch and a photo of the foamboard
        you just cut.
      </div>
    );
  }

  return (
    <ol className="divide-y divide-line rounded-lg border border-line bg-white">
      <ScrollToEntry />
      {entries.map((entry) => {
        const content = (
          <>
            <div className="flex items-center gap-2 font-mono text-xs text-hc-muted">
              <time dateTime={entry.createdAt.toISOString()}>{formatDate(entry.createdAt)}</time>
              <span aria-hidden>·</span>
              <span className="tabular-nums text-hc-dark">
                {formatHoursExact(minutesToHours(entry.minutes))}
              </span>
              <span className="ml-1 rounded-md border border-line px-1.5 py-px font-sans text-xs">
                {entry.phase === "design" ? "Design" : "Build"}
              </span>
            </div>

            <Markdown className="mt-3">{entry.body}</Markdown>

            {entry.photos.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {entry.photos.map((src, i) => (
                  <li key={src}>
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
                    >
                      {/* Uploads live on R2 or /public, at arbitrary sizes. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`Photo ${i + 1} from this session`}
                        loading="lazy"
                        className="size-20 rounded-lg border border-line object-cover sm:size-24"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}

            <LapseList lapses={entry.lapses} />
          </>
        );
        return (
          <li key={entry.id} id={entryAnchor(entry.id)} className="scroll-mt-6 px-5 py-5">
            {deletable.has(entry.id) ? (
              <EditableLogEntry entry={entry} lapse={lapse}>{content}</EditableLogEntry>
            ) : content}
          </li>
        );
      })}
    </ol>
  );
}
