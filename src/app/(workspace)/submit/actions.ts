"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { idvMessage, isIdvVerified, refreshIdv } from "@/lib/auth/idv";
import { requireUser } from "@/lib/auth/session";
import { fetchBom, isBomError } from "@/lib/bom";
import { getDb } from "@/lib/db";
import {
  projects,
  reviews,
  submissions,
  type DesignSubmissionData,
  type FlightSubmissionData,
} from "@/lib/db/schema";
import { rawFileUrl } from "@/lib/github";
import { detailsMessage, detailsStatus } from "@/lib/hca-details";
import { CLAIM_MINUTES } from "@/lib/reviews";
import { notifySubmitted } from "@/lib/slack-notify";
import { isInReview, type ProjectStatus } from "@/lib/status";
import {
  formatHoursExact,
  formatUSD,
  maxGrantCents,
  minutesToHours,
  parseUSDCents,
  toTier,
} from "@/lib/tiers";
import {
  NO_REPO_MESSAGE,
  SUBMIT_FROM,
  designChecks,
  flightChecks,
  hasPendingSubmission,
  loadOwnProject,
} from "@/lib/submissions";
import { isUploadUrl } from "@/lib/upload-rules";
import {
  COST_MESSAGE,
  MAX_LEARNED_CHARS,
  MIN_LEARNED_CHARS,
  type FieldErrors,
  type SubmitState,
} from "./form-state";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

const designInput = z.object({
  tier: z.enum(["1", "2", "3"], { error: "Pick a tier." }).transform(Number),
});

/**
 * Moves the project into review only if it's still in a submittable status.
 * The condition makes double submits and races harmless: only one wins.
 */
async function lockForReview(
  projectId: string,
  ownerId: string,
  from: readonly ProjectStatus[],
  to: ProjectStatus,
  tier?: number,
): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(projects)
    .set({ status: to, updatedAt: new Date(), ...(tier ? { tier } : {}) })
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.ownerId, ownerId),
        inArray(projects.status, [...from]),
      ),
    )
    .returning({ id: projects.id });
  return rows.length > 0;
}

export async function submitDesign(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  const user = await requireUser();
  const projectId = str(formData, "projectId");

  const parsed = designInput.safeParse({
    tier: str(formData, "tier"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const idv = await refreshIdv(user);
  if (!isIdvVerified(idv.status)) return { error: idvMessage(idv.status, idv.fresh) };
  const detailsReason = detailsMessage(await detailsStatus(user));
  if (detailsReason) return { error: detailsReason };

  const own = await loadOwnProject(projectId, user.id);
  if (!own || !SUBMIT_FROM.design.includes(own.project.status)) {
    return { error: "This aircraft can't go to Design Review right now." };
  }
  const { project, entries, hackatime } = own;

  const checks = designChecks(project, entries, hackatime);
  if (!checks.hasRepo) return { error: NO_REPO_MESSAGE };
  if (!checks.repo) return { error: "Your repo link doesn't point to a GitHub repo. Fix that first." };
  if (!checks.ready) {
    return { error: "The checklist isn't done yet. You need a description, a cover image and at least one design entry." };
  }
  if (await hasPendingSubmission(project.id)) {
    return { error: "There's already a submission waiting for a reviewer." };
  }

  const { tier } = parsed.data;
  const costCents = parseUSDCents(str(formData, "cost"));
  if (costCents === null) return { fieldErrors: { cost: COST_MESSAGE } };
  const hours = minutesToHours(checks.minutes);
  const maxCents = maxGrantCents(hours, toTier(tier));
  if (costCents > maxCents) {
    return {
      fieldErrors: {
        cost: `With ${formatHoursExact(hours)} at Tier ${tier}, the most you can ask for is ${formatUSD(maxCents)}.`,
      },
    };
  }

  // The BOM is optional. Link it for the reviewer if it's there.
  const bom = await fetchBom(project.repoUrl);
  const hasBom = !isBomError(bom) || bom.error === "unreadable";

  const data: DesignSubmissionData = {
    costCents,
    ...(hasBom ? { bomUrl: rawFileUrl(checks.repo, "bom.csv") } : {}),
  };

  if (!(await lockForReview(project.id, user.id, SUBMIT_FROM.design, "design_review", tier))) {
    return { error: "This aircraft can't go to Design Review right now." };
  }

  const db = await getDb();
  let submissionId: string;
  try {
    const [created] = await db
      .insert(submissions)
      .values({ projectId: project.id, kind: "design", data })
      .returning({ id: submissions.id });
    submissionId = created.id;
  } catch {
    // Put the project back so the maker can try again.
    await db
      .update(projects)
      .set({ status: project.status, tier: project.tier })
      .where(eq(projects.id, project.id));
    return { error: "Something went wrong sending that. Wait a minute and try again." };
  }

  await logAudit(user.id, "submission.create", "submission", submissionId, {
    idv: idv.status,
    projectId: project.id,
    kind: "design",
    tier,
    previousTier: project.tier,
    designMinutes: checks.minutes,
    costCents,
  });

  after(() => notifySubmitted(submissionId));
  revalidatePath(`/projects/${project.id}`);
  revalidatePath("/hangar");
  revalidatePath("/admin/reviews");
  redirect(`/submit/done?kind=design&project=${project.id}`);
}

function httpLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export async function submitFlight(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  const user = await requireUser();
  const projectId = str(formData, "projectId");
  const fieldErrors: FieldErrors = {};

  // The form uploads files first (uploadFile) and sends their URLs here.
  const source = str(formData, "videoSource");
  const rawVideo = str(formData, "videoUrl").trim();
  let videoUrl: string | null = null;
  if (source === "upload") {
    videoUrl = isUploadUrl(rawVideo, "video") ? rawVideo : null;
    if (!videoUrl) fieldErrors.video = "Upload your flight video.";
  } else if (source === "link") {
    videoUrl = rawVideo.length <= 2000 ? httpLink(rawVideo) : null;
    if (!videoUrl) fieldErrors.video = "Paste a link to your video, like a YouTube or Drive URL.";
  } else {
    fieldErrors.video = "Upload a video or paste a link.";
  }

  const finalPhotoUrl = str(formData, "finalPhotoUrl").trim();
  if (!isUploadUrl(finalPhotoUrl, "photo")) fieldErrors.finalPhoto = "Add a photo of the finished build.";

  const learned = str(formData, "learned").trim();
  if (learned.length < MIN_LEARNED_CHARS) {
    fieldErrors.learned = `Write at least ${MIN_LEARNED_CHARS} characters.`;
  } else if (learned.length > MAX_LEARNED_CHARS) {
    fieldErrors.learned = `Keep it under ${MAX_LEARNED_CHARS.toLocaleString("en-US")} characters.`;
  }

  if (Object.keys(fieldErrors).length > 0 || !videoUrl) return { fieldErrors };

  const idv = await refreshIdv(user);
  if (!isIdvVerified(idv.status)) return { error: idvMessage(idv.status, idv.fresh) };
  const detailsReason = detailsMessage(await detailsStatus(user));
  if (detailsReason) return { error: detailsReason };

  const own = await loadOwnProject(projectId, user.id);
  if (!own || !SUBMIT_FROM.flight.includes(own.project.status)) {
    return { error: "This aircraft can't go to Build Review right now." };
  }
  const { project, entries, hackatime } = own;

  const checks = flightChecks(project, entries, hackatime);
  if (!checks.hasRepo) return { error: NO_REPO_MESSAGE };
  if (!checks.ready) return { error: "Log at least one build entry first." };
  if (await hasPendingSubmission(project.id)) {
    return { error: "There's already a submission waiting for a reviewer." };
  }

  const data: FlightSubmissionData = { videoUrl, finalPhotoUrl, learned };

  if (!(await lockForReview(project.id, user.id, SUBMIT_FROM.flight, "flight_review"))) {
    return { error: "This aircraft can't go to Build Review right now." };
  }

  const db = await getDb();
  let submissionId: string;
  try {
    const [created] = await db
      .insert(submissions)
      .values({ projectId: project.id, kind: "flight", data })
      .returning({ id: submissions.id });
    submissionId = created.id;
  } catch {
    await db.update(projects).set({ status: project.status }).where(eq(projects.id, project.id));
    return { error: "Something went wrong sending that. Wait a minute and try again." };
  }

  await logAudit(user.id, "submission.create", "submission", submissionId, {
    idv: idv.status,
    projectId: project.id,
    kind: "flight",
    buildMinutes: checks.minutes,
    videoSource: source,
  });

  after(() => notifySubmitted(submissionId));
  revalidatePath(`/projects/${project.id}`);
  revalidatePath("/hangar");
  revalidatePath("/admin/reviews");
  redirect(`/submit/done?kind=flight&project=${project.id}`);
}

/**
 * Takes a submission back out of the queue so the maker can change things. It
 * gives up their spot: submitting again makes a new one at the back. Not while
 * a reviewer has it open, or their work would be for nothing.
 */
export async function unship(
  projectId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  // The bound project id is the only input.
  void formData;
  const user = await requireUser();
  const db = await getDb();
  const error = await db.transaction(async (tx) => {
    // Held like decide() does, so a review and this can't both go through.
    const [project] = await tx
      .select()
      .from(projects)
      .where(and(eq(projects.id, String(projectId)), eq(projects.ownerId, user.id)))
      .for("update");
    if (!project || !isInReview(project.status)) return NOT_WAITING;
    const [waiting] = await tx
      .select({
        id: submissions.id,
        kind: submissions.kind,
        claimedById: submissions.claimedById,
        claimMinutes: sql<number | null>`extract(epoch from (now() - ${submissions.claimedAt})) / 60`.mapWith(Number),
      })
      .from(submissions)
      .where(and(eq(submissions.projectId, project.id), eq(submissions.status, "pending")))
      .for("update");
    if (!waiting) return NOT_WAITING;
    if (waiting.claimedById && waiting.claimedById !== user.id && waiting.claimMinutes !== null) {
      const left = Math.ceil(CLAIM_MINUTES - waiting.claimMinutes);
      if (left > 0) {
        return `A reviewer has this open right now, so you can't unship it. If they don't finish, try again in ${left} ${left === 1 ? "minute" : "minutes"}.`;
      }
    }

    // Back to where it was before, so earlier feedback still shows.
    const [sentBack] = await tx
      .select({ id: reviews.id })
      .from(reviews)
      .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
      .where(
        and(
          eq(reviews.projectId, project.id),
          eq(submissions.kind, waiting.kind),
          eq(reviews.result, "returned"),
        ),
      )
      .limit(1);
    const [fresh, returned] = SUBMIT_FROM[waiting.kind];
    await tx
      .update(submissions)
      .set({ status: "unshipped", claimedById: null, claimedAt: null })
      .where(eq(submissions.id, waiting.id));
    await tx
      .update(projects)
      .set({ status: sentBack ? returned : fresh, updatedAt: new Date() })
      .where(eq(projects.id, project.id));
    await logAudit(
      user.id,
      "submission.unship",
      "submission",
      waiting.id,
      { projectId: project.id, kind: waiting.kind },
      tx,
    );
    return null;
  });
  if (error) return { error };

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  revalidatePath("/admin", "layout");
  return {};
}

const NOT_WAITING = "This isn't waiting for a review any more. Reload the page to see where it is.";
