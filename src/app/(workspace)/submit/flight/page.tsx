import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Checklist, type CheckItem } from "@/components/submit/Checklist";
import { DetailsHint, detailsChecklistItems } from "@/components/submit/DetailsChecklist";
import { FlightSubmitForm } from "@/components/submit/FlightSubmitForm";
import { BONUS_NAME, previewBonuses, totalFuel } from "@/components/streaks/money";
import { Fuel, FuelIcon } from "@/components/ui/Fuel";
import { IdvHint, idvChecklistItem } from "@/components/submit/IdvChecklist";
import { idvMessage, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import { detailsMessage, detailsStatus } from "@/lib/hca-details";
import { latestApprovedReview } from "@/lib/projects";
import {
  NO_REPO_MESSAGE,
  SUBMIT_FROM,
  flightChecks,
  loadOwnProject,
  repoEditHref,
} from "@/lib/submissions";
import { bonusPercents } from "@/lib/streak-bonuses";
import { RESOLUTION_ENDS, RESOLUTION_PERCENT, streakDay } from "@/lib/streaks";
import { FUEL_PER_HOUR, formatHoursExact, fuelFor, minutesToHours } from "@/lib/tiers";

export const metadata: Metadata = { title: "Maiden flight · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function FlightSubmitPage({ searchParams }: Props) {
  return (
    <div className="logbook mx-auto max-w-2xl">
      <Suspense fallback={<SubmitSkeleton />}>
        <FlightSubmit searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function SubmitSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-4 w-32 rounded bg-line" />
      <div className="mt-3 h-8 w-56 rounded-lg bg-line" />
      <div className="mt-6 h-24 rounded-lg border border-line bg-white" />
      <div className="mt-6 h-[520px] rounded-lg border border-line bg-white" />
    </div>
  );
}

async function FlightSubmit({ searchParams }: Props) {
  const user = await requireUser();
  const raw = (await searchParams).project;
  const projectId = Array.isArray(raw) ? raw[0] : raw;
  if (!projectId) redirect("/hangar");

  const own = await loadOwnProject(projectId, user.id);
  if (!own || !SUBMIT_FROM.flight.includes(own.project.status)) {
    redirect(`/projects/${projectId}`);
  }
  const { project, entries, hackatime } = own;

  const [idv, details] = await Promise.all([refreshIdv(user), detailsStatus(user)]);
  const checks = flightChecks(project, entries, hackatime);
  const hours = minutesToHours(checks.minutes);
  const unused = (await latestApprovedReview(project.id, "design"))?.unusedHours ?? 0;

  const base = fuelFor(hours + unused);
  const percents = await bonusPercents(user.id, project.createdAt, new Date());
  const bonuses = previewBonuses(base, percents);
  const stillOpen = percents.resolution === "open" && streakDay(new Date(), user.timeZone) <= RESOLUTION_ENDS;
  const bonusItems: CheckItem[] = bonuses.map((b) => ({
    ok: true,
    info: true,
    label:
      b.kind === "streak"
        ? `${BONUS_NAME.streak} +${b.percent}% (best streak ${percents.streakDays} days)`
        : `${BONUS_NAME.resolution} +${b.percent}%`,
    value: <Fuel amount={b.fuel} />,
  }));
  if (stillOpen) {
    bonusItems.push({
      ok: true,
      info: true,
      label: `${BONUS_NAME.resolution}, once you keep your resolution`,
      value: `+${RESOLUTION_PERCENT}% later`,
    });
  }
  if (bonuses.length > 0) {
    bonusItems.push({
      ok: true,
      info: true,
      label: "Total if every hour is approved",
      value: <Fuel amount={totalFuel(base, bonuses)} />,
    });
  }

  const idvItem = idvChecklistItem(idv);
  const accountBlock = idvItem.ok ? detailsMessage(details) : idvMessage(idv.status, idv.fresh);
  const items: CheckItem[] = [
    idvItem,
    ...detailsChecklistItems(details),
    {
      ok: checks.hasRepo,
      label: "GitHub repo added",
      value: checks.hasRepo ? "added" : "not yet",
    },
    {
      ok: checks.entryCount > 0,
      label: "At least one build entry",
      value: `${checks.entryCount} logged`,
    },
    {
      ok: checks.minutes > 0,
      label: "Build hours",
      value: (
        <>
          {formatHoursExact(hours)} × {FUEL_PER_HOUR} = <Fuel amount={fuelFor(hours)} />
        </>
      ),
    },
    ...(unused > 0
      ? [
          {
            ok: true,
            label: "Unused design hours",
            value: (
              <>
                {formatHoursExact(unused)} × {FUEL_PER_HOUR} = <Fuel amount={fuelFor(unused)} />
              </>
            ),
          },
        ]
      : []),
    ...(base > 0 ? bonusItems : []),
  ];

  return (
    <>
      <Link
        href={`/projects/${project.id}`}
        className="text-sm text-hc-muted transition-colors hover:text-hc-dark"
      >
        ← {project.title}
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Maiden flight</h1>
      <p className="mt-1 text-hc-dark/70">
        Time to fly it. Send in the video and tell us what you learned. Approved build hours, and
        design hours your grant didn&apos;t use, earn <FuelIcon className="mx-0.5" /> fuel for the
        shop.
      </p>

      <h2 className="mt-8 mb-2 text-sm text-hc-muted">Checklist</h2>
      <Checklist items={items} />
      <IdvHint {...idv} />
      <DetailsHint status={details} />
      {!checks.hasRepo && (
        <p className="mt-3 text-sm text-hc-dark/70">
          <Link
            href={repoEditHref(project.id)}
            className="text-hc-blue-dark underline underline-offset-2 hover:text-hc-dark"
          >
            Add your GitHub repo
          </Link>{" "}
          on the project page, then come back here.
        </p>
      )}

      <div className="mt-8">
        <FlightSubmitForm
          projectId={project.id}
          blockedReason={
            accountBlock ?? (!checks.hasRepo
              ? NO_REPO_MESSAGE
              : checks.ready
                ? null
                : "Log at least one build entry first.")
          }
        />
      </div>
    </>
  );
}
