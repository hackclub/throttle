import Link from "next/link";
import { BomList } from "@/components/project/BomList";
import { FlightLogFeed } from "@/components/project/FlightLogFeed";
import { AboutProject, SubmissionPanel } from "@/components/review/ReviewPanels";
import { ReviewRow } from "@/components/review/ReviewRow";
import { StatusPill, SubmissionPill, TierPill } from "@/components/ui/Pill";
import { cx } from "@/components/ui/cx";
import type { DeletedProject } from "@/lib/admin";
import { CATEGORY_LABEL } from "@/lib/categories";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { formatHours } from "@/lib/tiers";
import { BannedPill, DetailList, EmptyPanel, Section, adminUserHref, panel } from "./AdminUI";

const KIND_LABEL = { design: "Design Review", flight: "Build Review" } as const;

/** The copy kept of a deleted project. Read only. */
export function DeletedProjectView({ project }: { project: DeletedProject }) {
  const { snapshot, names } = project;
  const { project: saved, reviews, notes, shadowBan, staffPick } = snapshot;
  const repo = parseRepoUrl(saved.repoUrl);
  const nameOf = (id: string) => names.get(id) ?? "unknown";
  // Dates come out of the copy as strings.
  const entries = snapshot.entries.map((e) => ({
    ...e,
    createdAt: new Date(e.createdAt),
    lapses: e.lapses.map((l) => ({ ...l, recordedAt: new Date(l.recordedAt) })),
  }));
  const submissions = snapshot.submissions.map((s) => ({
    ...s,
    createdAt: new Date(s.createdAt),
    claimedAt: s.claimedAt ? new Date(s.claimedAt) : null,
  }));

  return (
    <div className="space-y-8">
      <header className="min-w-0">
        <h1 className="text-2xl font-bold break-words">{project.title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
          <span className="inline-flex items-center rounded-md bg-hc-dark px-2 py-0.5 text-xs font-medium text-white">
            Deleted
          </span>
          <span className="text-hc-muted">by {project.deletedByName}</span>
          <span className="text-hc-muted">
            · <time dateTime={project.deletedAt.toISOString()}>{formatDateTime(project.deletedAt)}</time>
          </span>
        </div>
        <p className="mt-2 max-w-2xl text-sm break-words whitespace-pre-line text-hc-dark/80">
          {project.reason ?? "The maker deleted their own draft."}
        </p>
      </header>

      <AboutProject project={saved} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Details">
          <div className={cx(panel, "px-5 py-4")}>
            <DetailList
              items={[
                [
                  "Maker",
                  <span key="maker" className="flex flex-wrap items-center gap-1.5">
                    <Link href={adminUserHref(project.ownerNumber)} className="hover:underline">
                      {project.ownerName}
                    </Link>
                    {project.ownerBanned && <BannedPill />}
                  </span>,
                ],
                ["Category", CATEGORY_LABEL[project.category]],
                ["Tier", <TierPill key="tier" tier={project.tier} />],
                ["Status it had", <StatusPill key="status" status={project.status} />],
                ["Time", formatHours(project.minutes, "minutes")],
                [
                  "Repo",
                  repo && (
                    <a
                      key="repo"
                      href={repoWebUrl(repo)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-hc-blue-dark hover:underline"
                    >
                      {repoWebUrl(repo).replace("https://", "")}
                    </a>
                  ),
                ],
                [
                  "Hackatime",
                  snapshot.hackatime
                    .map((h) => `${h.name} (${formatDuration(h.designSeconds + h.buildSeconds)})`)
                    .join(", "),
                ],
                ["Likes", String(snapshot.likes)],
                ["Staff pick", staffPick && `Picked by ${nameOf(staffPick.pickedById)}`],
                ["Shadow ban", shadowBan && `${shadowBan.reason} (${nameOf(shadowBan.bannedById)})`],
                ["Created", formatDate(new Date(saved.createdAt))],
                ["Updated", formatDate(new Date(saved.updatedAt))],
              ]}
            />
          </div>
        </Section>

        <Section title="Notes">
          {notes.length === 0 ? (
            <EmptyPanel>No notes</EmptyPanel>
          ) : (
            <ul className={cx(panel, "divide-y divide-line text-sm")}>
              {notes.map((note) => (
                <li key={note.id} className="space-y-1 px-5 py-3">
                  <p className="break-words whitespace-pre-line">{note.body}</p>
                  <p className="text-xs text-hc-muted">
                    {nameOf(note.authorId)} · {formatDateTime(new Date(note.createdAt))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {snapshot.bom && snapshot.bom.rows.length > 0 && (
        <Section title="Parts list">
          <BomList rows={snapshot.bom.rows} />
        </Section>
      )}

      <Section title="Submissions">
        {submissions.length === 0 ? (
          <EmptyPanel>Never submitted</EmptyPanel>
        ) : (
          submissions.map((submission) => (
            <div key={submission.id} className="space-y-2">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {KIND_LABEL[submission.kind]}
                <SubmissionPill status={submission.status} />
                <span className="text-xs text-hc-muted">{formatDateTime(submission.createdAt)}</span>
              </p>
              <SubmissionPanel submission={submission} />
            </div>
          ))
        )}
      </Section>

      <Section title="Reviews">
        {reviews.length === 0 ? (
          <EmptyPanel>No reviews</EmptyPanel>
        ) : (
          <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
            {reviews.map((r) => {
              const kind = submissions.find((s) => s.id === r.submissionId)?.kind ?? "design";
              return (
                <li key={r.id}>
                  <ReviewRow
                    review={{ ...r, kind, createdAt: new Date(r.createdAt), reviewerName: nameOf(r.reviewerId) }}
                    title={KIND_LABEL[kind]}
                    links={null}
                    narrow
                    open
                  />
                </li>
              );
            })}
          </ol>
        )}
      </Section>

      <Section title="Journal">
        {entries.length === 0 ? (
          <EmptyPanel>Nothing was logged</EmptyPanel>
        ) : (
          <FlightLogFeed entries={entries} deletable={new Set()} />
        )}
      </Section>
    </div>
  );
}
