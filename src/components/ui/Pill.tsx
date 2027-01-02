import type { IdvStatus, Submission } from "@/lib/db/schema";
import { idvLabels } from "@/lib/idv-label";
import { STATUS_LABEL, type ProjectStatus } from "@/lib/status";
import { TIERS, isTier } from "@/lib/tiers";
import { cx } from "./cx";

const pill =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium";

// Text stays dark on every tint so the label is readable; the dot carries the colour.
const tone: Record<ProjectStatus, { bg: string; dot: string }> = {
  drafting: { bg: "bg-hc-muted/15 text-hc-dark", dot: "bg-hc-muted" },
  design_review: { bg: "bg-hc-yellow/20 text-hc-dark", dot: "bg-hc-yellow" },
  flight_review: { bg: "bg-hc-yellow/20 text-hc-dark", dot: "bg-hc-yellow" },
  parts_funded: { bg: "bg-hc-blue/15 text-hc-dark", dot: "bg-hc-blue" },
  design_returned: { bg: "bg-hc-red/15 text-hc-dark", dot: "bg-hc-red" },
  flight_returned: { bg: "bg-hc-red/15 text-hc-dark", dot: "bg-hc-red" },
  airborne: { bg: "bg-hc-green/20 text-hc-dark", dot: "bg-hc-green" },
  rejected: { bg: "bg-hc-dark text-white", dot: "bg-white/70" },
};

export function StatusPill({ status, className }: { status: ProjectStatus; className?: string }) {
  const t = tone[status];
  return (
    <span className={cx(pill, t.bg, className)}>
      <span aria-hidden className={cx("size-1.5 rounded-full", t.dot)} />
      {STATUS_LABEL[status]}
    </span>
  );
}

const idvTone = {
  verified: tone.airborne,
  pending: tone.design_review,
  rejected: tone.design_returned,
  over_18: tone.design_returned,
  not_found: tone.drafting,
  needs_submission: tone.drafting,
};

export function IdvPill({ status }: { status: IdvStatus | null }) {
  const t = idvTone[status ?? "needs_submission"];
  return (
    <span className={cx(pill, t.bg)}>
      <span aria-hidden className={cx("size-1.5 rounded-full", t.dot)} />
      ID {status ? idvLabels[status] : "unknown"}
    </span>
  );
}

export function NewMemberPill({ isNew }: { isNew: boolean | null }) {
  if (!isNew) return null;
  return (
    <span className={cx(pill, "bg-hc-purple/15 text-hc-dark")}>
      <span aria-hidden className="size-1.5 rounded-full bg-hc-purple" />
      New to Hack Club
    </span>
  );
}

const submissionTone: Record<Submission["status"], { bg: string; dot: string; label: string }> = {
  pending: { bg: "bg-hc-yellow/20 text-hc-dark", dot: "bg-hc-yellow", label: "In review" },
  approved: { bg: "bg-hc-green/20 text-hc-dark", dot: "bg-hc-green", label: "Approved" },
  returned: { bg: "bg-hc-red/15 text-hc-dark", dot: "bg-hc-red", label: "Sent back" },
  rejected: { bg: "bg-hc-dark text-white", dot: "bg-white/70", label: "Rejected" },
  unshipped: { bg: "bg-hc-muted/15 text-hc-dark", dot: "bg-hc-muted", label: "Unshipped" },
};

export function SubmissionPill({
  status,
  className,
}: {
  status: Submission["status"];
  className?: string;
}) {
  const t = submissionTone[status];
  return (
    <span className={cx(pill, t.bg, className)}>
      <span aria-hidden className={cx("size-1.5 rounded-full", t.dot)} />
      {t.label}
    </span>
  );
}

export function TierPill({ tier, className }: { tier: number; className?: string }) {
  return (
    <span className={cx(pill, "border border-line bg-white text-hc-dark", className)}>
      {isTier(tier) ? TIERS[tier].name : `Tier ${tier}`}
    </span>
  );
}
