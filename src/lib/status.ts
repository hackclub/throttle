import type { LogEntry, Project } from "@/lib/db/schema";

export type ProjectStatus = Project["status"];
export type LogPhase = LogEntry["phase"];

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  drafting: "Drafting",
  design_review: "In design review",
  design_returned: "Design sent back",
  parts_funded: "Parts funded",
  flight_review: "In flight review",
  flight_returned: "Flight sent back",
  airborne: "Airborne",
  rejected: "Rejected",
};

/**
 * What visitors see. Being sent back is between the maker and the reviewer, so
 * it shows as still working on it.
 */
export function publicStatus(status: ProjectStatus): ProjectStatus {
  if (status === "design_returned") return "drafting";
  if (status === "flight_returned") return "parts_funded";
  return status;
}

export const STEPS = [
  "Drafting",
  "Design review",
  "Parts funded",
  "Flight review",
  "Airborne",
] as const;

// Returned projects sit on the step they were sent back from. Rejected
// projects have no meaningful step, so they report -1.
const STEP_INDEX: Record<ProjectStatus, number> = {
  drafting: 0,
  design_review: 1,
  design_returned: 1,
  parts_funded: 2,
  flight_review: 3,
  flight_returned: 3,
  airborne: 4,
  rejected: -1,
};

export function stepIndex(status: ProjectStatus): number {
  return STEP_INDEX[status];
}

export function needsChanges(status: ProjectStatus): boolean {
  return status === "design_returned" || status === "flight_returned";
}

/** Waiting on a reviewer. Nothing in the journal changes while this is true. */
export function isInReview(status: ProjectStatus): boolean {
  return status === "design_review" || status === "flight_review";
}

/** Finished one way or the other. */
export function isClosed(status: ProjectStatus): boolean {
  return status === "airborne" || status === "rejected";
}

/** Journal entries count as design hours until parts are funded, build hours after. */
export function logPhaseFor(status: ProjectStatus): LogPhase {
  return status === "drafting" || status === "design_review" || status === "design_returned"
    ? "design"
    : "build";
}

/**
 * One-line version of the project page's NextStep panel. `phaseMinutes` is
 * what's logged in the phase the project is currently in.
 */
export function nextStepSentence(
  status: ProjectStatus,
  phaseMinutes: number,
  hasRepo = true,
): string {
  switch (status) {
    case "drafting":
      if (phaseMinutes > 0 && !hasRepo) {
        return "Add your GitHub repo with a bom.csv in the root, then send it to Design Review.";
      }
      return phaseMinutes > 0
        ? "Make sure your repo has a bom.csv in the root, then send it to Design Review."
        : "Log your first design session. Once you've got some hours in, send it to Design Review.";
    case "design_returned":
      return "Your design came back with notes. Read them, fix what they flagged, and resubmit.";
    case "design_review":
      return "A reviewer has your design. Your journal is locked until they're done.";
    case "parts_funded":
      return phaseMinutes > 0
        ? "Get it in the air, film the maiden flight, then send it to Flight Review."
        : "Your parts are funded. Go order them and log your first build session.";
    case "flight_returned":
      return "Your flight came back with notes. Read them, fix what they flagged, and resubmit.";
    case "flight_review":
      return "A reviewer is watching your flight video. Your journal is locked until they're done.";
    case "airborne":
      return "It flew and it shipped. Nice work.";
    case "rejected":
      return "This aircraft has been closed and won't go any further.";
  }
}

/** Statuses where entries of a phase can still be added or removed. */
export const OPEN_STATUSES: Record<LogPhase, readonly ProjectStatus[]> = {
  design: ["drafting", "design_returned"],
  build: ["parts_funded", "flight_returned"],
};
