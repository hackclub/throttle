"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { sendAllToAirtable, sendToAirtable } from "@/lib/airtable";
import { logAudit } from "@/lib/audit";
import { requireAdmin, requireReviewer } from "@/lib/auth/session";
import { fetchCommits } from "@/lib/commits";
import { getDb } from "@/lib/db";
import { isBanned } from "@/lib/db/bans";
import {
  auditLog,
  logEntries,
  projects,
  reviews,
  submissions,
  users,
  type DesignSubmissionData,
  type Project,
} from "@/lib/db/schema";
import { sameHours } from "@/lib/justification";
import { listHackatime } from "@/lib/hackatime";
import { latestApprovedReview, reviewableMinutes } from "@/lib/projects";
import { CLAIM_MINUTES, nextPendingProject, reviewHref } from "@/lib/reviews";
import { notifyGrantSent, notifyReviewed } from "@/lib/slack-notify";
import { bonusPercents, payReviewBonuses } from "@/lib/streak-bonuses";
import { fuelFor, grantFor, isTier, minutesToHours, toTier } from "@/lib/tiers";
import {
  MAX_OVERRIDE_HOURS,
  MAX_REVIEW_TEXT_CHARS,
  MIN_FEATURES_CHARS,
  MIN_HOURS_REASON_CHARS,
  MIN_JUSTIFICATION_CHARS,
  RESULTS,
  type DecideState,
  type ReviewResult,
} from "./form-state";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/**
 * Marks the submission as being looked at by this reviewer, unless someone
 * else holds a claim younger than CLAIM_MINUTES.
 */
export async function claimSubmission(submissionId: string): Promise<{ claimed: boolean }> {
  const user = await requireReviewer();
  const db = await getDb();
  const rows = await db
    .update(submissions)
    .set({ claimedById: user.id, claimedAt: sql`now()` })
    .where(
      and(
        eq(submissions.id, submissionId),
        eq(submissions.status, "pending"),
        or(
          isNull(submissions.claimedById),
          eq(submissions.claimedById, user.id),
          isNull(submissions.claimedAt),
          lt(submissions.claimedAt, sql`now() - ${sql.raw(`interval '${CLAIM_MINUTES} minutes'`)}`),
        ),
      ),
    )
    .returning({ id: submissions.id });
  return { claimed: rows.length > 0 };
}

const TAKEN_BACK = "The maker unshipped this, so there's nothing to review right now.";

const NEXT_STATUS: Record<"design" | "flight", Record<ReviewResult, Project["status"]>> = {
  design: { approved: "parts_funded", returned: "design_returned", rejected: "rejected" },
  flight: { approved: "airborne", returned: "flight_returned", rejected: "rejected" },
};

export async function decide(_prev: DecideState, formData: FormData): Promise<DecideState> {
  const user = await requireReviewer();
  const submissionId = str(formData, "submissionId");
  const result = str(formData, "result") as ReviewResult;
  if (!RESULTS.includes(result)) return { error: "Pick Approve, Return or Reject." };

  const db = await getDb();
  const [row] = await db
    .select({ submission: submissions, project: projects })
    .from(submissions)
    .innerJoin(projects, eq(submissions.projectId, projects.id))
    .where(eq(submissions.id, submissionId))
    .limit(1);
  if (!row) return { error: "That submission doesn't exist." };
  const { submission, project } = row;
  // Reviewers can build too, but never approve their own aircraft: that would
  // let them pay themselves a grant. Admins are trusted to review their own.
  if (project.ownerId === user.id && user.role !== "admin") {
    return { error: "You can't review your own aircraft. Ask another reviewer." };
  }
  if (submission.status === "unshipped") return { error: TAKEN_BACK };
  if (submission.status !== "pending") return { error: "This submission was already decided." };
  if (result === "approved" && (await isBanned(project.ownerId))) {
    return { error: "This maker is banned, so you can't approve it. You can still send it back or reject it." };
  }

  const fieldErrors: NonNullable<DecideState["fieldErrors"]> = {};

  // Recomputed here so the panel can't send a different number.
  const entries = await db
    .select({ phase: logEntries.phase, minutes: logEntries.minutes, createdAt: logEntries.createdAt })
    .from(logEntries)
    .where(eq(logEntries.projectId, project.id));
  const hoursSubmitted = minutesToHours(reviewableMinutes(entries, await listHackatime(project.id), submission));

  const rawOverride = str(formData, "hoursOverride").trim();
  let hoursOverride: number | null = null;
  if (rawOverride !== "") {
    const n = Number(rawOverride);
    if (!Number.isFinite(n) || n < 0 || n > MAX_OVERRIDE_HOURS) {
      fieldErrors.hoursOverride = `Hours must be between 0 and ${MAX_OVERRIDE_HOURS}.`;
    } else {
      const rounded = Math.round(n * 100) / 100;
      hoursOverride = sameHours(rounded, hoursSubmitted) ? null : rounded;
    }
  }

  const projectTier = toTier(project.tier);
  const rawTier = Number(str(formData, "tier") || projectTier);
  if (!isTier(rawTier)) fieldErrors.tier = "Pick a tier.";
  const tierOverride = isTier(rawTier) && rawTier !== projectTier ? rawTier : null;

  const justification = str(formData, "justification").trim();
  if (justification.length < MIN_JUSTIFICATION_CHARS[result]) {
    fieldErrors.justification = `Write at least ${MIN_JUSTIFICATION_CHARS[result]} characters: what did you check?`;
  } else if (justification.length > MAX_REVIEW_TEXT_CHARS) {
    fieldErrors.justification = `Keep it under ${MAX_REVIEW_TEXT_CHARS.toLocaleString("en-US")} characters.`;
  }

  const technicalFeatures = str(formData, "technicalFeatures").trim();
  if (result === "approved" && technicalFeatures.length < MIN_FEATURES_CHARS) {
    fieldErrors.technicalFeatures = `Write at least ${MIN_FEATURES_CHARS} characters: what did they make?`;
  } else if (technicalFeatures.length > MAX_REVIEW_TEXT_CHARS) {
    fieldErrors.technicalFeatures = `Keep it under ${MAX_REVIEW_TEXT_CHARS.toLocaleString("en-US")} characters.`;
  }

  // Needed when the hours changed. Otherwise it can say why nothing was deflated.
  const hoursChangeReason = str(formData, "hoursChangeReason").trim();
  if (result === "approved" && hoursOverride !== null && hoursChangeReason.length < MIN_HOURS_REASON_CHARS) {
    fieldErrors.hoursChangeReason = `Write at least ${MIN_HOURS_REASON_CHARS} characters: why this number?`;
  } else if (hoursChangeReason.length > MAX_REVIEW_TEXT_CHARS) {
    fieldErrors.hoursChangeReason = `Keep it under ${MAX_REVIEW_TEXT_CHARS.toLocaleString("en-US")} characters.`;
  }

  const feedback = str(formData, "feedback").trim();
  if (result !== "approved" && feedback.length === 0) {
    fieldErrors.feedback = "Tell the builder what to change.";
  } else if (feedback.length > MAX_REVIEW_TEXT_CHARS) {
    fieldErrors.feedback = `Keep it under ${MAX_REVIEW_TEXT_CHARS.toLocaleString("en-US")} characters.`;
  }

  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const hours = hoursOverride ?? hoursSubmitted;
  const tier = tierOverride ?? projectTier;
  const approved = result === "approved";
  const design = submission.kind === "flight" ? await latestApprovedReview(project.id, "design") : null;
  const commits = approved
    ? await fetchCommits(project.repoUrl, { since: design?.createdAt ?? null, until: submission.createdAt })
    : null;
  let grant = 0;
  let unusedHours = 0;
  let fuel = 0;
  if (approved && submission.kind === "design") {
    const { costCents } = submission.data as DesignSubmissionData;
    ({ cents: grant, unusedHours } = grantFor(hours, tier, costCents));
  } else if (approved) {
    unusedHours = design?.unusedHours ?? 0;
    fuel = fuelFor(hours + unusedHours);
  }
  // Worked out before the transaction. The resolution is read inside it.
  const streak = fuel > 0
    ? (await bonusPercents(project.ownerId, project.createdAt, submission.createdAt)).streakPercent
    : 0;

  // All of it saves or none of it does, so a dropped connection can't leave a
  // project stuck in review or a maker unpaid.
  let reviewId: string | null;
  try {
    reviewId = await db.transaction(async (tx) => {
      // Holds the project still, so it can't be deleted halfway through.
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, project.id)).for("update");
      // Only one decision can flip it out of pending, so a double click or two
      // reviewers deciding at once can't pay out twice.
      const locked = await tx
        .update(submissions)
        .set({ status: result, claimedById: null, claimedAt: null })
        .where(and(eq(submissions.id, submission.id), eq(submissions.status, "pending")))
        .returning({ id: submissions.id });
      if (locked.length === 0) return null;

      const [review] = await tx
        .insert(reviews)
        .values({
          submissionId: submission.id,
          projectId: project.id,
          reviewerId: user.id,
          result,
          hoursSubmitted,
          hoursOverride,
          tier: projectTier,
          tierOverride,
          grantCents: grant,
          unusedHours,
          fuel,
          justification,
          technicalFeatures: technicalFeatures || null,
          hoursChangeReason: hoursChangeReason || null,
          commits,
          feedback: feedback || null,
        })
        .returning({ id: reviews.id });

      await tx
        .update(projects)
        .set({
          status: NEXT_STATUS[submission.kind][result],
          ...(approved && submission.kind === "design" ? { tier } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, project.id));

      if (fuel > 0) {
        await tx
          .update(users)
          .set({ fuel: sql`${users.fuel} + ${fuel}` })
          .where(eq(users.id, project.ownerId));
      }
      // Fuel is only ever above 0 on an approved Build Review.
      const bonuses = fuel > 0
        ? await payReviewBonuses(tx, { userId: project.ownerId, reviewId: review.id, fuel, streak })
        : [];

      await logAudit(
        user.id,
        `review.${result}`,
        "submission",
        submission.id,
        {
          projectId: project.id,
          reviewId: review.id,
          kind: submission.kind,
          hoursSubmitted,
          hoursOverride,
          tier,
          tierOverride,
          grantCents: grant,
          unusedHours,
          fuel,
          ...(bonuses.length ? { bonuses: bonuses.map(({ kind, percent, fuel }) => ({ kind, percent, fuel })) } : {}),
        },
        tx,
      );
      return review.id;
    });
  } catch (err) {
    // Just the cause: the full error has the reviewer's private notes in it.
    console.error("[reviews] couldn't save a decision", err instanceof Error ? (err.cause ?? err.message) : err);
    return { error: "That didn't save, and nothing was changed. Give it another try." };
  }
  if (!reviewId) return { error: "Someone else just decided this one, or the maker unshipped it." };
  const savedId = reviewId;
  after(() => notifyReviewed(savedId));

  revalidatePath("/admin", "layout");
  revalidatePath(`/projects/${project.id}`);
  revalidatePath("/hangar");

  const next = await nextPendingProject(submission.kind, user.id);
  redirect(next ? reviewHref(next) : `/admin/reviews?kind=${submission.kind}`);
}

/** Records (in the audit log) that an approved design grant was sent on HCB. */
export async function markGrantSent(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const reviewId = str(formData, "reviewId");
  const db = await getDb();

  const [row] = await db
    .select({ review: reviews, kind: submissions.kind })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  if (!row || row.kind !== "design" || row.review.result !== "approved") return;

  const [already] = await db
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, "grant.sent"),
        eq(auditLog.targetType, "review"),
        eq(auditLog.targetId, reviewId),
      ),
    )
    .limit(1);
  if (already) return;

  await logAudit(user.id, "grant.sent", "review", reviewId, {
    projectId: row.review.projectId,
    grantCents: row.review.grantCents,
  });
  after(() => notifyGrantSent(reviewId));
  revalidatePath("/admin", "layout");
}

/** Approving never sends anything to Airtable. An admin does, with this. */
export async function sendReviewToAirtable(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  await sendToAirtable(str(formData, "reviewId"), user.id);
  revalidatePath("/admin", "layout");
}

/** Everything on the approved list that isn't in Airtable yet. */
export async function sendAllReviewsToAirtable(): Promise<void> {
  const user = await requireAdmin();
  await sendAllToAirtable(user.id);
  revalidatePath("/admin", "layout");
}
