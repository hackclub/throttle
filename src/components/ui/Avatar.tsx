import { cx } from "./cx";

/** Someone's picture. Their initial sits behind it, for when there's no picture or it won't load. */
export function Avatar({ name, url, className }: { name: string; url: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-mist font-mono font-semibold text-hc-dark/70 uppercase",
        className,
      )}
    >
      {Array.from(name.trim())[0]}
      {url && (
        // A background, because a failed <img> shows a broken-image icon over the initial.
        <span
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${JSON.stringify(url)})` }}
        />
      )}
    </span>
  );
}
