import Link from "next/link";
import { LikeButton } from "@/components/explore/LikeButton";
import { Picture } from "@/components/explore/Picture";
import { Avatar } from "@/components/ui/Avatar";
import { StatusPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import { CATEGORY_LABEL } from "@/lib/categories";
import type { ExploreCard } from "@/lib/explore";
import { pictureSource } from "@/lib/picture-src";
import { profileHref } from "@/lib/profiles";
import { formatHours } from "@/lib/tiers";

/** A maker's name. Profiles need a sign-in, so it's only a link for people who have. */
export function Maker({ name, number, signedIn }: { name: string; number: number; signedIn: boolean }) {
  if (!signedIn) return <span className="min-w-0 truncate">{name}</span>;
  return (
    <Link
      href={profileHref(number)}
      className="relative z-10 min-w-0 truncate rounded-sm text-hc-blue-dark hover:underline focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
    >
      {name}
    </Link>
  );
}

export function ProjectCard({
  card,
  signedIn,
  pick = false,
  eager = false,
}: {
  card: ExploreCard;
  signedIn: boolean;
  /** A staff pick: bigger, with a darker edge and a yellow stripe. */
  pick?: boolean;
  eager?: boolean;
}) {
  return (
    <li
      className={cx(
        "relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-white transition-colors",
        pick ? "border-hc-dark/60 hover:border-hc-dark" : "border-line hover:border-hc-muted",
      )}
    >
      {pick && <div aria-hidden className="h-1.5 bg-hc-yellow" />}
      <div className="relative aspect-video border-b border-line bg-mist">
        <Picture
          source={pictureSource(card.coverUrl)}
          alt=""
          eager={eager}
          sizes={
            pick
              ? "(min-width: 1152px) 544px, (min-width: 640px) 50vw, 100vw"
              : "(min-width: 1152px) 360px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          }
        />
      </div>
      <div className={cx("flex flex-1 flex-col gap-2", pick ? "px-5 py-4" : "px-4 py-3")}>
        <h3 className={cx("line-clamp-2 font-bold break-words", pick && "text-xl")}>
          {/* Stretched over the whole card. The maker link and like button sit above it. */}
          <Link
            href={`/projects/${card.id}`}
            className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-hc-blue focus-visible:after:ring-inset"
          >
            {card.title}
          </Link>
        </h3>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Avatar name={card.makerName} url={card.makerAvatar} className="size-6 text-xs" />
          <Maker name={card.makerName} number={card.makerNumber} signedIn={signedIn} />
        </div>
        <p className="text-sm text-hc-muted">
          {CATEGORY_LABEL[card.category]} ·{" "}
          <span className="font-mono tabular-nums">{formatHours(card.minutes, "minutes")}</span>
        </p>
        {card.pitch && <p className="line-clamp-2 text-sm break-words text-hc-dark/80">{card.pitch}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <StatusPill status={card.status} />
          <div className="relative z-10">
            <LikeButton
              projectId={card.id}
              title={card.title}
              likes={card.likes}
              liked={card.liked}
              own={card.own}
              signedIn={signedIn}
            />
          </div>
        </div>
      </div>
    </li>
  );
}
