import Link from "next/link";
import type { ReactNode } from "react";
import { UnshipControl } from "@/components/project/UnshipControl";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import type { LogEntry, Project, Submission } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { parseRepoUrl } from "@/lib/github";
import type { PublicReview } from "@/lib/projects";
import { detailsEditHref, repoEditHref } from "@/lib/submissions";
import { formatHoursExact, minutesToHours } from "@/lib/tiers";

type Props = {
  project: Pick<Project, "id" | "status" | "repoUrl" | "pitch" | "coverUrl">;
  entries: Pick<LogEntry, "phase" | "minutes">[];
  /** From linked Hackatime projects, on top of the journal. */
  hackatimeMinutes: Record<LogEntry["phase"], number>;
  /** Newest first. */
  submissions: Pick<Submission, "id" | "kind" | "status" | "createdAt">[];
  /** Newest first. */
  reviews: Pick<PublicReview, "submissionId" | "result" | "feedback">[];
  /** Owner of a project that's still open. Viewers see the state, not the buttons. */
  canAct: boolean;
};

export function NextStep({ project, entries, hackatimeMinutes, submissions, reviews, canAct }: Props) {
  const { status } = project;

  if (status === "design_review" || status === "flight_review") {
    const pending = submissions.find((s) => s.status === "pending");
    return (
      <Panel title="In review">
        <p className="text-sm text-hc-dark/80">
          {status === "design_review"
            ? "A reviewer is going over your design."
            : "A reviewer is watching your flight video."}{" "}
          Your journal is locked until they&apos;re done.
        </p>
        {pending && (
          <p className="mt-3 font-mono text-xs text-hc-muted">
            Submitted {formatDate(pending.createdAt)}
          </p>
        )}
        {pending && canAct && <UnshipControl projectId={project.id} kind={pending.kind} />}
      </Panel>
    );
  }

  if (status === "airborne") {
    return (
      <Panel title="Airborne">
        <p className="text-sm text-hc-dark/80">It flew and it shipped. Nice work.</p>
      </Panel>
    );
  }

  const latestFeedback = (kind: Submission["kind"], result: PublicReview["result"]) => {
    const kindOf = new Map(submissions.map((s) => [s.id, s.kind]));
    return reviews.find((r) => r.result === result && kindOf.get(r.submissionId) === kind)
      ?.feedback;
  };

  if (status === "rejected") {
    const feedback =
      latestFeedback("flight", "rejected") ?? latestFeedback("design", "rejected");
    return (
      <Panel title="Rejected">
        <p className="text-sm text-hc-dark/80">This aircraft has been closed and won&apos;t go any further.</p>
        {feedback && <Feedback text={feedback} />}
      </Panel>
    );
  }

  const designPhase = status === "drafting" || status === "design_returned";
  const phase = designPhase ? "design" : "build";
  const phaseEntries = entries.filter((e) => e.phase === phase);
  const phaseMinutes = phaseEntries.reduce((sum, e) => sum + e.minutes, 0) + hackatimeMinutes[phase];
  const feedback =
    status === "design_returned"
      ? latestFeedback("design", "returned")
      : status === "flight_returned"
        ? latestFeedback("flight", "returned")
        : null;

  const logged = (
    <span className="font-mono text-xs text-hc-muted">
      {phaseEntries.length} logged · {formatHoursExact(minutesToHours(phaseMinutes))}
    </span>
  );

  const editDetails = (label: string) =>
    canAct && (
      <Link href={detailsEditHref(project.id)} className="text-hc-blue-dark hover:underline">
        {label}
      </Link>
    );
  const hasDescription = project.pitch.trim() !== "";
  const hasCover = project.coverUrl !== null;
  const detailChecks: Check[] = [
    { ok: hasDescription, label: "Description", detail: !hasDescription && editDetails("Add one") },
    { ok: hasCover, label: "Cover image", detail: !hasCover && editDetails("Add one") },
  ];

  // Nothing design-related can happen without a repo, so that comes first.
  if (project.repoUrl === null) {
    return (
      <Panel title="Next: Add your GitHub repo">
        {feedback && <Feedback text={feedback} />}
        <p className="mb-3 text-sm text-hc-dark/80">
          {designPhase
            ? "You'll need it before you submit for Design Review."
            : "You'll need it before you submit your maiden flight."}
        </p>
        <Checklist
          checks={[
            { ok: false, label: "GitHub repo added" },
            {
              ok: phaseEntries.length > 0,
              label: designPhase ? "At least one design entry" : "At least one build entry",
              detail: logged,
            },
            ...(designPhase ? detailChecks : []),
          ]}
        />
        {canAct && (
          <Button href={repoEditHref(project.id)} className="mt-5 w-full">
            Add your GitHub repo
          </Button>
        )}
      </Panel>
    );
  }

  if (designPhase) {
    const checks: Check[] = [
      { ok: phaseEntries.length > 0, label: "At least one design entry", detail: logged },
      { ok: parseRepoUrl(project.repoUrl) !== null, label: "Repo linked" },
      ...detailChecks,
    ];
    const ready = checks.every((c) => c.ok);
    return (
      <Panel title="Next: Design Review">
        {feedback && <Feedback text={feedback} />}
        <Checklist checks={checks} />
        {canAct && (
          <Button
            href={`/submit/design?project=${project.id}`}
            disabled={!ready}
            className="mt-5 w-full"
          >
            Submit for Design Review
          </Button>
        )}
      </Panel>
    );
  }

  const checks: Check[] = [
    { ok: phaseEntries.length > 0, label: "At least one build entry", detail: logged },
  ];
  const ready = checks.every((c) => c.ok);
  return (
    <Panel title="Next: Build Review">
      {feedback && <Feedback text={feedback} />}
      <Checklist checks={checks} />
      <p className="mt-3 text-sm text-hc-muted">
        Take it up, film the maiden flight, and send in the video.
      </p>
      {canAct && (
        <Button
          href={`/submit/flight?project=${project.id}`}
          disabled={!ready}
          className="mt-5 w-full"
        >
          Submit maiden flight
        </Button>
      )}
    </Panel>
  );
}

type Check = { ok: boolean; label: string; detail?: ReactNode };

function Checklist({ checks }: { checks: Check[] }) {
  return (
    <ul className="space-y-2.5">
      {checks.map((c) => (
        <li key={c.label} className="flex items-start gap-2.5 text-sm">
          <Icon
            name={c.ok ? "check" : "x"}
            label={c.ok ? "Done" : "Not yet"}
            className={cx("mt-0.5 shrink-0", c.ok ? "text-hc-dark" : "text-hc-red")}
          />
          <span className="min-w-0">
            <span className={c.ok ? "text-hc-dark" : "text-hc-dark/80"}>{c.label}</span>
            {c.detail && <span className="block">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Feedback({ text }: { text: string }) {
  return (
    <div className="mb-4 rounded-lg border border-l-2 border-line border-l-hc-red px-3 py-2.5">
      <p className="text-xs text-hc-muted">Reviewer feedback</p>
      <p className="mt-1 text-sm whitespace-pre-line text-hc-dark">{text}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white px-5 py-4">
      <h2 className="mb-3 text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

export function NextStepSkeleton() {
  return <div className="h-48 rounded-lg border border-line bg-white" aria-hidden />;
}
