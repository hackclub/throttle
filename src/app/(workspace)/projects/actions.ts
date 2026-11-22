"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, exists, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { aircraftCategory, logEntries, projects } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { canDeleteEntry, canEdit } from "@/lib/projects";
import { OPEN_STATUSES, isInReview, logPhaseFor } from "@/lib/status";
import { isUploadUrl } from "@/lib/upload-rules";
import {
  MAX_BODY_CHARS,
  MAX_PHOTOS,
  MAX_PITCH_CHARS,
  MIN_BODY_CHARS,
  MIN_ENTRY_MINUTES,
  MIN_PHOTOS,
  MINUTE_STEPS,
  REPO_EDITABLE_STATUSES,
  REPO_URL_ERROR,
  type CreateProjectState,
  type FieldErrors,
  type LogEntryState,
  type RepoUrlState,
} from "./form-state";

// Not a policy limit, just a guard against typos and integer overflow.
const SANITY_MAX_MINUTES = 60_000;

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

// Empty is fine (add it later). Anything typed has to be a GitHub repo link.
const optionalRepoUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || parseRepoUrl(v) !== null, REPO_URL_ERROR);

/** Canonical https://github.com/owner/repo, or null for an empty field. */
function canonicalRepoUrl(value: string): string | null {
  const ref = parseRepoUrl(value);
  return ref ? repoWebUrl(ref) : null;
}

const projectInput = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Give it a name. 3 characters or more.")
    .max(80, "That name's too long. Keep it under 80 characters."),
  category: z.enum(aircraftCategory.enumValues, { error: "Pick a category." }),
  tier: z.enum(["1", "2", "3"], { error: "Pick a tier." }).transform(Number),
  repoUrl: optionalRepoUrl,
  pitch: z
    .string()
    .trim()
    .min(1, "Tell us what you're building in a line or two.")
    .max(MAX_PITCH_CHARS, `Keep the pitch under ${MAX_PITCH_CHARS} characters.`),
});

export async function createProject(
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const user = await requireUser();

  const parsed = projectInput.safeParse({
    title: str(formData, "title"),
    category: str(formData, "category"),
    tier: str(formData, "tier"),
    repoUrl: str(formData, "repoUrl"),
    pitch: str(formData, "pitch"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const { title, category, tier, pitch } = parsed.data;
  const repoUrl = canonicalRepoUrl(parsed.data.repoUrl);

  const db = await getDb();
  const [created] = await db
    .insert(projects)
    .values({ ownerId: user.id, title, category, tier, repoUrl, pitch })
    .returning({ id: projects.id });

  await logAudit(user.id, "project.create", "project", created.id, {
    tier,
    category,
    hasRepo: repoUrl !== null,
  });
  revalidatePath("/hangar");
  redirect(`/projects/${created.id}`);
}

/**
 * Adds, changes or clears the repo link. Bound to the project id by the
 * form, so it runs as (projectId, prevState, formData). Only the owner can
 * do it, and only while the project is drafting or sent back.
 */
export async function updateRepoUrl(
  projectId: string,
  _prev: RepoUrlState,
  formData: FormData,
): Promise<RepoUrlState> {
  const user = await requireUser();

  const parsed = optionalRepoUrl.safeParse(str(formData, "repoUrl"));
  if (!parsed.success) return { error: REPO_URL_ERROR };
  const repoUrl = canonicalRepoUrl(parsed.data);

  const db = await getDb();
  const [project] = await db
    .select({ id: projects.id, repoUrl: projects.repoUrl })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  // Same condition as the read, so a submission that lands in between wins.
  const updated = project
    ? await db
        .update(projects)
        .set({ repoUrl })
        .where(
          and(
            eq(projects.id, projectId),
            eq(projects.ownerId, user.id),
            inArray(projects.status, [...REPO_EDITABLE_STATUSES]),
          ),
        )
        .returning({ id: projects.id })
    : [];
  if (!project || updated.length === 0) {
    return { error: "You can't change the repo on this aircraft right now." };
  }

  if (project.repoUrl !== repoUrl) {
    await logAudit(user.id, "project.repo", "project", projectId, {
      from: project.repoUrl,
      to: repoUrl,
    });
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { saved: { repoUrl } };
}

export async function addLogEntry(
  prev: LogEntryState,
  formData: FormData,
): Promise<LogEntryState> {
  const user = await requireUser();
  // Keep the composer mounted (and its inputs filled) when we bounce it.
  const fail = (s: Omit<LogEntryState, "savedId">): LogEntryState => ({ ...s, savedId: prev.savedId });

  const projectId = str(formData, "projectId");
  const db = await getDb();
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project || !canEdit(user, project) || isInReview(project.status)) {
    return fail({ error: "This journal is locked right now, so you can't add to it." });
  }

  const fieldErrors: FieldErrors = {};

  const hours = Number(str(formData, "hours") || "0");
  const mins = Number(str(formData, "minutes") || "0");
  const minutes = hours * 60 + mins;
  if (
    !Number.isInteger(hours) ||
    hours < 0 ||
    !(MINUTE_STEPS as readonly number[]).includes(mins) ||
    !Number.isInteger(minutes)
  ) {
    fieldErrors.time = "Type whole hours, then pick the minutes.";
  } else if (minutes < MIN_ENTRY_MINUTES) {
    fieldErrors.time = `Log at least ${MIN_ENTRY_MINUTES} minutes per entry.`;
  } else if (minutes > SANITY_MAX_MINUTES) {
    fieldErrors.time = "That's over 1,000 hours in one entry. Check the number.";
  }

  const body = str(formData, "body").trim();
  if (body.length < MIN_BODY_CHARS) {
    fieldErrors.body = `Write at least ${MIN_BODY_CHARS} characters. What did you work on, and what broke?`;
  } else if (body.length > MAX_BODY_CHARS) {
    fieldErrors.body = `That's a lot. Keep it under ${MAX_BODY_CHARS.toLocaleString("en-US")} characters.`;
  }

  // The composer uploads photos first (uploadFile) and sends their URLs.
  const urls = [
    ...new Set(
      formData
        .getAll("photos")
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
  if (urls.length < MIN_PHOTOS) {
    fieldErrors.photos = "Add at least one photo.";
  } else if (urls.length > MAX_PHOTOS) {
    fieldErrors.photos = `That's too many photos. ${MAX_PHOTOS} per entry, max.`;
  } else if (!urls.every((u) => isUploadUrl(u, "photo"))) {
    fieldErrors.photos = "One of the photos didn't upload properly. Remove it and add it again.";
  }

  if (Object.keys(fieldErrors).length > 0) return fail({ fieldErrors });

  const phase = logPhaseFor(project.status);
  const [entry] = await db
    .insert(logEntries)
    .values({ projectId, authorId: user.id, minutes, body, photos: urls, phase })
    .returning({ id: logEntries.id });
  // Bumps updatedAt so the hangar sorts recently worked-on aircraft first.
  await db.update(projects).set({ updatedAt: new Date() }).where(eq(projects.id, projectId));

  await logAudit(user.id, "log.create", "log_entry", entry.id, {
    projectId,
    minutes,
    phase,
    photos: urls.length,
  });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { savedId: entry.id };
}

export async function deleteLogEntry(formData: FormData): Promise<void> {
  const user = await requireUser();
  const entryId = str(formData, "entryId");
  const db = await getDb();

  const [row] = await db
    .select({ entry: logEntries, project: projects })
    .from(logEntries)
    .innerJoin(projects, eq(logEntries.projectId, projects.id))
    .where(eq(logEntries.id, entryId))
    .limit(1);
  if (!row || !canDeleteEntry(user, row.project, row.entry)) return;

  // Re-check the status in the same statement so a submission that lands
  // between the read and the delete can't lose hours it already counted.
  const deleted = await db
    .delete(logEntries)
    .where(
      and(
        eq(logEntries.id, entryId),
        exists(
          db
            .select({ id: projects.id })
            .from(projects)
            .where(
              and(
                eq(projects.id, row.project.id),
                eq(projects.ownerId, user.id),
                inArray(projects.status, [...OPEN_STATUSES[row.entry.phase]]),
              ),
            ),
        ),
      ),
    )
    .returning({ id: logEntries.id });
  if (deleted.length === 0) return;

  await logAudit(user.id, "log.delete", "log_entry", entryId, {
    projectId: row.project.id,
    minutes: row.entry.minutes,
    phase: row.entry.phase,
  });
  revalidatePath(`/projects/${row.project.id}`);
  revalidatePath("/hangar");
}
