import { Icon } from "@/components/ui/Icon";
import { formatDate, formatDuration } from "@/lib/format";
import { lapseUrl, type LapseInfo } from "@/lib/lapse-time";

export function LapseThumb({ lapse }: { lapse: Pick<LapseInfo, "thumbnailUrl"> }) {
  return (
    <span className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-mist text-hc-muted">
      {lapse.thumbnailUrl ? (
        // Hosted by Lapse, at arbitrary sizes.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={lapse.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <Icon name="play" />
      )}
    </span>
  );
}

/** The Lapses on a journal entry, linking out to watch them. */
export function LapseList({ lapses }: { lapses: LapseInfo[] }) {
  if (lapses.length === 0) return null;
  return (
    <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
      {lapses.map((lapse) => (
        <li key={lapse.id}>
          <a
            href={lapseUrl(lapse.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40"
          >
            <LapseThumb lapse={lapse} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{lapse.name}</span>
              <span className="block font-mono text-xs text-hc-muted">
                Lapse · {formatDate(lapse.recordedAt)}
              </span>
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums">{formatDuration(lapse.seconds)}</span>
            <Icon name="external" size={14} className="shrink-0 text-hc-muted" />
          </a>
        </li>
      ))}
    </ul>
  );
}
