import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { RolePill } from "@/components/admin/AdminUI";
import { ActivityGrid } from "@/components/hangar/ActivityGrid";
import { ProfileEditor } from "@/components/profile/ProfileEditor";
import { ProfileStreak } from "@/components/streaks/ProfileStreak";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusPill, TierPill } from "@/components/ui/Pill";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/cx";
import { requireUser } from "@/lib/auth/session";
import { CATEGORY_LABEL } from "@/lib/categories";
import { formatDate } from "@/lib/format";
import { getStreakView } from "@/lib/maker-streak";
import { getProfile, onPublicProfile, recentPhotos, refreshProfile, shadowBannedIds } from "@/lib/profiles";
import { listProjectsForUser, loggedDaysForUser, type ProjectSummary } from "@/lib/projects";
import { publicStatus } from "@/lib/status";
import { formatHours } from "@/lib/tiers";

type Props = { params: Promise<{ number: string }> };

// No name here: link previews are read by anyone, and profiles aren't for everyone.
export const metadata: Metadata = { title: "Profile · Throttle", robots: { index: false } };

const MAX_PHOTOS = 6;

const card = "rounded-lg border border-line bg-white";
const panelTitle = "font-mono text-xs font-semibold uppercase tracking-wider text-hc-dark";

// Makers are teens, so unlike a single aircraft's page this needs a sign-in.
export default function ProfilePage({ params }: Props) {
  return (
    <div className="logbook">
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent params={params} />
      </Suspense>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="flex items-center gap-4">
        <div className="size-20 rounded-full bg-line" />
        <div className="h-9 w-56 max-w-full rounded-lg bg-line" />
      </div>
      <div className={`h-20 ${card}`} />
      <div className={`h-48 ${card}`} />
      <div className={`h-64 ${card}`} />
    </div>
  );
}

async function ProfileContent({ params }: Props) {
  const viewer = await requireUser();
  const profile = await getProfile((await params).number);
  if (!profile) notFound();

  const isOwner = viewer.id === profile.id;
  const seesAll = isOwner || viewer.role === "admin";
  const all = await listProjectsForUser(profile.id);
  const hidden = seesAll ? null : await shadowBannedIds(profile.id);
  const shown = hidden ? all.filter((p) => onPublicProfile(p) && !hidden.has(p.id)) : all;
  const ids = shown.map((p) => p.id);
  const [days, photos, streak] = await Promise.all([
    loggedDaysForUser(profile.id, ids),
    recentPhotos(ids, MAX_PHOTOS),
    getStreakView(profile.id, !seesAll),
  ]);
  // The viewer's own was already refreshed when their session was read.
  if (!isOwner) after(() => refreshProfile(profile.id));

  const minutes = shown.reduce((sum, p) => sum + p.designMinutes + p.buildMinutes, 0);
  const stats = [
    { label: "Logged", value: formatHours(minutes, "minutes") },
    { label: "Aircraft", value: shown.length },
    { label: "Flown", value: shown.filter((p) => p.status === "airborne").length },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-4 border-b border-line pb-6">
        <Avatar name={profile.name} url={profile.avatarUrl} className="size-20 text-3xl" />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl break-words sm:text-3xl">{profile.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-hc-dark/80">
            {profile.role !== "maker" && <RolePill role={profile.role} />}
            <span>
              Joined <time dateTime={profile.createdAt.toISOString()}>{formatDate(profile.createdAt)}</time>
            </span>
          </div>
          {profile.bio && <p className="mt-3 max-w-xl break-words text-hc-dark">{profile.bio}</p>}
        </div>
        {isOwner ? (
          <Button href="/projects/new">
            <Icon name="plus" />
            New aircraft
          </Button>
        ) : (
          profile.slackId && (
            <Button
              href={`https://hackclub.slack.com/team/${encodeURIComponent(profile.slackId)}`}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
            >
              Slack profile
              <Icon name="external" size={14} />
            </Button>
          )
        )}
        {seesAll && (
          <div className="basis-full space-y-3">
            <ProfileEditor
              userId={profile.id}
              name={profile.name}
              nameIsCustom={profile.nameIsCustom}
              bio={profile.bio}
              own={isOwner}
            />
            {isOwner && (
              <p className="text-sm text-hc-muted">
                Anyone signed in to Throttle can see this page. They don&apos;t see rejected aircraft, or ones with
                nothing logged yet. Your picture comes from Slack.
              </p>
            )}
          </div>
        )}
      </header>

      <div className={cx(card, "grid grid-cols-3")}>
        {stats.map((s, i) => (
          <Stat
            key={s.label}
            label={s.label}
            value={s.value}
            className={cx("border-line px-4 py-4 sm:px-5", i > 0 && "border-l")}
          />
        ))}
      </div>

      {streak && <ProfileStreak view={streak} own={isOwner} />}

      <section className={cx(card, "min-w-0 px-5 py-4")}>
        <h2 className={cx("mb-3", panelTitle)}>Activity</h2>
        <ActivityGrid days={days} />
      </section>

      <section className="space-y-3">
        <h2 className={panelTitle}>Aircraft</h2>
        {shown.length === 0 ? (
          <p className={cx(card, "px-5 py-10 text-center text-sm text-hc-dark/80")}>
            {isOwner ? "You haven't started an aircraft yet." : "Nothing to see yet."}
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <AircraftCard key={p.id} project={p} status={seesAll ? p.status : publicStatus(p.status)} />
            ))}
          </ul>
        )}
      </section>

      {photos.length > 0 && (
        <section className="space-y-3">
          <h2 className={panelTitle}>From the journals</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {photos.map((photo) => (
              <li key={photo.url}>
                <Link
                  href={`/projects/${photo.projectId}`}
                  title={photo.title}
                  className="block overflow-hidden rounded-lg border border-line focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={`Journal photo from ${photo.title}`}
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AircraftCard({ project, status }: { project: ProjectSummary; status: ProjectSummary["status"] }) {
  return (
    <li className={cx(card, "min-w-0 overflow-hidden transition-colors hover:border-hc-muted")}>
      <Link
        href={`/projects/${project.id}`}
        className="flex h-full flex-col focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none focus-visible:ring-inset"
      >
        {project.coverUrl ? (
          // Uploads live on R2 or our own server, at arbitrary sizes.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={project.coverUrl}
            alt=""
            loading="lazy"
            className="aspect-video w-full border-b border-line object-cover"
          />
        ) : (
          <div className="flex aspect-video items-center justify-center border-b border-line bg-mist text-xs text-hc-muted">
            No cover image
          </div>
        )}
        <div className="flex flex-1 flex-col gap-2 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate font-medium">{project.title}</h3>
            <p className="text-sm text-hc-muted">
              {CATEGORY_LABEL[project.category]} ·{" "}
              <span className="font-mono tabular-nums">
                {formatHours(project.designMinutes + project.buildMinutes, "minutes")}
              </span>
            </p>
          </div>
          {project.pitch && <p className="line-clamp-2 text-sm break-words text-hc-dark/80">{project.pitch}</p>}
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
            <StatusPill status={status} />
            <TierPill tier={project.tier} />
          </div>
        </div>
      </Link>
    </li>
  );
}
