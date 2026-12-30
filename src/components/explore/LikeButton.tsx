"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { likeProject } from "@/app/(workspace)/explore/actions";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";

const base =
  "inline-flex h-10 min-w-14 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 " +
  "font-mono text-sm text-hc-dark tabular-nums transition-[color,background-color,border-color,transform] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40";
const pressable = "hover:border-hc-muted hover:bg-mist active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100";

type Props = {
  projectId: string;
  title: string;
  likes: number;
  liked: boolean;
  /** Your own project: shows the count, can't be pressed. */
  own: boolean;
  signedIn: boolean;
};

export function LikeButton({ projectId, title, likes, liked, own, signedIn }: Props) {
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic({ likes, liked }, (state, want: boolean) =>
    want === state.liked ? state : { liked: want, likes: state.likes + (want ? 1 : -1) },
  );

  const content = (
    <>
      <Icon name="heart" size={18} className={shown.liked ? "text-hc-red" : undefined} fill={shown.liked ? "currentColor" : "none"} />
      {shown.likes.toLocaleString("en-US")}
      <span className="sr-only"> {shown.likes === 1 ? "like" : "likes"}</span>
    </>
  );

  if (!signedIn) {
    return (
      <Link href="/signin" title="Sign in to like projects" className={cx(base, pressable)}>
        <span className="sr-only">Sign in to like {title}, </span>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={own ? undefined : shown.liked}
      aria-disabled={own || undefined}
      title={own ? "You can't like your own project" : undefined}
      onClick={() => {
        if (own) return;
        const want = !shown.liked;
        startTransition(async () => {
          setShown(want);
          // If the request never arrives, the button goes back to how it was.
          await likeProject(projectId, want).catch(() => {});
        });
      }}
      className={cx(base, own ? "cursor-default opacity-60" : pressable)}
    >
      <span className="sr-only">Like {title}, </span>
      {content}
    </button>
  );
}
