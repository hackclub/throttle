import Link from "next/link";
import { Clamp } from "@/components/explore/Clamp";
import { Picture } from "@/components/explore/Picture";
import { Maker } from "@/components/explore/ProjectCard";
import { Markdown } from "@/components/Markdown";
import { Avatar } from "@/components/ui/Avatar";
import { cx } from "@/components/ui/cx";
import type { listExploreJournals } from "@/lib/explore";
import { formatTimestamp, timeAgo } from "@/lib/format";
import { pictureSource } from "@/lib/picture-src";
import { formatHoursExact, minutesToHours } from "@/lib/tiers";

type Journals = Awaited<ReturnType<typeof listExploreJournals>>;

export function JournalFeed({ entries, now, signedIn }: { entries: Journals["entries"]; now: Date; signedIn: boolean }) {
  return (
    <ol className="space-y-4">
      {entries.map((entry, index) => {
        const href = `/projects/${entry.projectId}#entry-${entry.id}`;
        return (
          <li key={entry.id} className="min-w-0 rounded-lg border border-line bg-white px-4 py-4 sm:px-5">
            <article>
              <header className="flex min-w-0 gap-3">
                <Avatar name={entry.makerName} url={entry.makerAvatar} className="size-10 text-base" />
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 flex-wrap gap-x-1.5 font-bold break-words">
                    <Maker name={entry.makerName} number={entry.makerNumber} signedIn={signedIn} />
                    <span className="font-normal text-hc-muted">on</span>
                    <Link
                      href={`/projects/${entry.projectId}`}
                      className="min-w-0 rounded-sm break-words underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
                    >
                      {entry.projectTitle}
                    </Link>
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-xs text-hc-muted">
                    <time dateTime={entry.createdAt.toISOString()} title={formatTimestamp(entry.createdAt)}>
                      {timeAgo(entry.createdAt, now)}
                    </time>
                    <span aria-hidden>·</span>
                    <span className="text-hc-dark tabular-nums">
                      {formatHoursExact(minutesToHours(entry.minutes))}
                    </span>
                    <span className="rounded-md border border-line px-1.5 py-px font-sans">
                      {entry.phase === "design" ? "Design" : "Build"}
                    </span>
                  </div>
                </div>
              </header>

              <div className="mt-3">
                <Clamp>
                  <Markdown>{entry.body}</Markdown>
                </Clamp>
              </div>

              <Photos photos={entry.photos} title={entry.projectTitle} eager={index === 0} />

              {/* A plain link, so the browser jumps to the entry once the page has it. */}
              <a
                href={href}
                className="mt-3 inline-flex min-h-10 items-center rounded-sm text-sm font-bold text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
              >
                Read the journal
              </a>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

/** Up to four, laid out to suit how many there are. */
function Photos({ photos, title, eager }: { photos: string[]; title: string; eager: boolean }) {
  const all = photos.filter((url) => !url.endsWith(".heic"));
  if (all.length === 0) return null;
  const shown = all.slice(0, 4);
  const n = shown.length;
  const hidden = all.length - n;
  return (
    <ul className={cx("mt-4 grid gap-2", n === 3 ? "grid-cols-3" : n > 1 && "grid-cols-2")}>
      {shown.map((url, i) => (
        <li
          key={url}
          className={cx(
            "relative overflow-hidden rounded-lg border border-line bg-mist",
            n === 1 ? "aspect-video" : n === 4 ? "aspect-[4/3]" : "aspect-square",
          )}
        >
          <Picture
            source={pictureSource(url)}
            alt={`Photo ${i + 1} from ${title}`}
            eager={eager}
            sizes={
              n === 1
                ? "(min-width: 768px) 680px, 100vw"
                : n === 3
                  ? "(min-width: 768px) 224px, 33vw"
                  : "(min-width: 768px) 336px, 50vw"
            }
          />
          {hidden > 0 && i === n - 1 && (
            <span className="absolute inset-0 grid place-items-center bg-hc-dark/65 font-mono text-xl font-semibold text-on-color">
              +{hidden}
              <span className="sr-only"> more photos</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
