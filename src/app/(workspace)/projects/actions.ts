"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, exists, inArray, notInArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Db } from "@/lib/db";
import { aircraftCategory, logEntries, logEntryLapses, projectBoms, projectHackatime, projects, users } from "@/lib/db/schema";
import type { BomRow } from "@/lib/bom";
import { MAX_BOM_ROWS, isEmptyDraft, readDraft } from "@/lib/bom-list";
import { requireUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { deleteProjectKeepingCopy } from "@/lib/delete-project";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { canUnlink, listHackatime, measureLink, myHackatimeProjects, refreshHackatime } from "@/lib/hackatime";
import { MAX_HACKATIME_LINKS } from "@/lib/hackatime-time";
import { myLapses } from "@/lib/lapse";
import { MAX_LAPSES, lapseMinutes, type LapseInfo } from "@/lib/lapse-time";
import { canDeleteEntry, canEdit, canEditEntry } from "@/lib/projects";
import { OPEN_STATUSES, isInReview, logPhaseFor } from "@/lib/status";
import { syncResolution } from "@/lib/streak-bonuses";
import { streakDay, validTimeZone } from "@/lib/streaks";
import { COVER_ERROR, isCoverUrl, isUploadUrl } from "@/lib/upload-rules";
import {
  DETAILS_EDITABLE_STATUSES,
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
  type RenameState,
  type RepoUrlState,
} from "./form-state";

// Not a policy limit, just a guard against typos and integer overflow.
const SANITY_MAX_MINUTES = 60_000;

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** After journal entries change. It never fails the save: the timer catches up. */
async function keepResolutionRight(userId: string): Promise<void> {
  try {
    await syncResolution(userId);
  } catch (err) {
    console.error(`[streaks] resolution sync failed: ${err instanceof Error ? err.name : "unknown"}`);
  }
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
    .max(MAX_PITCH_CHARS, `Keep the description under ${MAX_PITCH_CHARS} characters.`),
  // Empty is fine while drafting. The form uploads the file and sends its URL.
  coverUrl: z
    .string()
    .refine((v) => v === "" || isCoverUrl(v), COVER_ERROR)
    .transform((v) => v || null),
});

const detailsInput = projectInput.omit({ repoUrl: true });

function projectDetails(formData: FormData) {
  return {
    title: str(formData, "title"),
    category: str(formData, "category"),
    tier: str(formData, "tier"),
    pitch: str(formData, "pitch"),
    coverUrl: str(formData, "coverUrl"),
  };
}

export async function createProject(
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const user = await requireUser();

  const parsed = projectInput.safeParse({
    ...projectDetails(formData),
    repoUrl: str(formData, "repoUrl"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const { title, category, tier, pitch, coverUrl } = parsed.data;
  const repoUrl = canonicalRepoUrl(parsed.data.repoUrl);

  const db = await getDb();
  const [created] = await db
    .insert(projects)
    .values({ ownerId: user.id, title, category, tier, repoUrl, pitch, coverUrl })
    .returning({ id: projects.id });

  await logAudit(user.id, "project.create", "project", created.id, {
    tier,
    category,
    hasRepo: repoUrl !== null,
  });
  revalidatePath("/hangar");
  redirect(`/projects/${created.id}`);
}

export async function updateProject(
  projectId: string,
  _prev: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const user = await requireUser();
  const parsed = detailsInput.safeParse(projectDetails(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error) };

  const db = await getDb();
  const allowed = and(
    eq(projects.id, projectId),
    eq(projects.ownerId, user.id),
    inArray(projects.status, [...DETAILS_EDITABLE_STATUSES]),
  );
  const saved = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(projects).where(allowed).for("update");
    if (!before) return false;
    const changes: Record<string, { from: string | number | null; to: string | number | null }> = {};
    for (const field of ["title", "category", "tier", "pitch", "coverUrl"] as const) {
      const to = parsed.data[field];
      if (before[field] !== to) changes[field] = { from: before[field], to };
    }
    if (Object.keys(changes).length) {
      await tx.update(projects).set(parsed.data).where(allowed);
      await logAudit(user.id, "project.update", "project", projectId, changes, tx);
    }
    return true;
  });
  if (!saved) return { error: "You can't edit the details of this aircraft right now." };
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { saved: true };
}

/** Just the name, which can change for longer than the other details: any time it isn't in review or closed. */
export async function renameProject(
  projectId: string,
  _prev: RenameState,
  formData: FormData,
): Promise<RenameState> {
  const user = await requireUser();
  const parsed = projectInput.shape.title.safeParse(str(formData, "title"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const title = parsed.data;

  const db = await getDb();
  const saved = await db.transaction(async (tx) => {
    const [project] = await tx.select().from(projects).where(eq(projects.id, projectId)).for("update");
    if (!project || !canEdit(user, project) || isInReview(project.status)) return false;
    if (project.title !== title) {
      await tx.update(projects).set({ title }).where(eq(projects.id, projectId));
      await logAudit(user.id, "project.rename", "project", projectId, { from: project.title, to: title }, tx);
    }
    return true;
  });
  if (!saved) return { error: "You can't rename this aircraft right now." };
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { saved: true };
}

export async function deleteProject(
  projectId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  // The bound project id is the only input to deletion.
  void formData;
  const user = await requireUser();
  const db = await getDb();
  const error = await db.transaction(async (tx) => {
    const result = await deleteProjectKeepingCopy(tx, projectId, {
      deletedById: user.id,
      reason: null,
      refuse: ({ project, submissions }) => {
        if (project.ownerId !== user.id) return "You can't delete this aircraft.";
        if (project.status !== "drafting" || submissions.length > 0) {
          return "This aircraft has already been submitted, so it can't be deleted.";
        }
      },
    });
    if (!result) return "You can't delete this aircraft.";
    if ("error" in result) return result.error;
    const { project, entries } = result.copy;
    await logAudit(user.id, "project.delete", "project", projectId, {
      title: project.title,
      category: project.category,
      tier: project.tier,
      entries: entries.length,
      minutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
    }, tx);
  });
  if (error) return { error };
  await keepResolutionRight(user.id);
  revalidatePath("/hangar");
  redirect("/hangar");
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

/**
 * Looks up the Lapses ticked in the form. Durations come from Lapse (or from
 * the entry, for ones already on it), never from the browser, and new ones have
 * to be the user's own.
 */
async function pickedLapses(
  userId: string,
  formData: FormData,
  attached: LapseInfo[] = [],
): Promise<{ lapses: LapseInfo[]; error?: string }> {
  const ids = [...new Set(formData.getAll("lapses").filter((v): v is string => typeof v === "string"))];
  if (ids.length > MAX_LAPSES) return { lapses: [], error: `${MAX_LAPSES} Lapses per entry, max.` };

  const known = new Map(attached.map((l) => [l.id, l]));
  if (ids.some((id) => !known.has(id))) {
    let mine: LapseInfo[] | null;
    try {
      mine = await myLapses(userId);
    } catch (err) {
      console.error("[lapse] couldn't check timelapses", err);
      return { lapses: [], error: "Couldn't reach Lapse to check those. Give it another try." };
    }
    if (!mine) return { lapses: [], error: "Lapse got disconnected. Connect it again to attach these." };
    for (const l of mine) if (!known.has(l.id)) known.set(l.id, l);
  }
  const lapses = ids.flatMap((id) => known.get(id) ?? []);
  return lapses.length === ids.length
    ? { lapses }
    : { lapses: [], error: "One of those Lapses isn't available any more. Untick it and try again." };
}

const LAPSE_USED = "One of those Lapses is already on another journal entry. Untick it and try again.";

/** Thrown inside a transaction to undo it when a Lapse was already taken. */
class LapseUsedError extends Error {}

/** Makes the entry's Lapses exactly these. */
async function saveLapses(tx: Pick<Db, "select" | "insert" | "delete">, entryId: string, lapses: LapseInfo[]) {
  const ids = lapses.map((l) => l.id);
  await tx.delete(logEntryLapses).where(
    and(eq(logEntryLapses.entryId, entryId), ids.length ? notInArray(logEntryLapses.id, ids) : undefined),
  );
  if (ids.length === 0) return;
  await tx.insert(logEntryLapses).values(lapses.map((l) => ({ ...l, entryId }))).onConflictDoNothing();
  const saved = await tx.select({ id: logEntryLapses.id }).from(logEntryLapses)
    .where(eq(logEntryLapses.entryId, entryId));
  if (saved.length !== ids.length) throw new LapseUsedError();
}

/** The form's time is on top of what's on these Lapses. */
function validateLogEntry(formData: FormData, lapses: LapseInfo[]) {
  const tracked = lapseMinutes(lapses);
  const fieldErrors: FieldErrors = {};

  const hours = Number(str(formData, "hours") || "0");
  const mins = Number(str(formData, "minutes") || "0");
  const minutes = tracked + hours * 60 + mins;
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
    fieldErrors.body = `Write at least ${MIN_BODY_CHARS} characters. Say what you made, why you did it that way, and what broke.`;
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
  // A Lapse already shows the work, so it can stand in for a photo.
  if (urls.length < MIN_PHOTOS && lapses.length === 0) {
    fieldErrors.photos = "Add at least one photo.";
  } else if (urls.length > MAX_PHOTOS) {
    fieldErrors.photos = `That's too many photos. ${MAX_PHOTOS} per entry, max.`;
  } else if (!urls.every((u) => isUploadUrl(u, "photo"))) {
    fieldErrors.photos = "One of the photos didn't upload properly. Remove it and add it again.";
  }

  return { fieldErrors, minutes, body, photos: urls };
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

  const { lapses, error: lapseError } = await pickedLapses(user.id, formData);
  if (lapseError) return fail({ fieldErrors: { lapses: lapseError } });
  const { fieldErrors, minutes, body, photos } = validateLogEntry(formData, lapses);
  if (Object.keys(fieldErrors).length) return fail({ fieldErrors });

  const phase = logPhaseFor(project.status);
  // The day it counts for in a streak, on their own clock.
  const sentZone = validTimeZone(str(formData, "timeZone"));
  const day = streakDay(new Date(), sentZone ?? user.timeZone);
  let entry: { id: string };
  try {
    entry = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(logEntries)
        .values({ projectId, authorId: user.id, minutes, body, photos, phase, day })
        .returning({ id: logEntries.id });
      await saveLapses(tx, created.id, lapses);
      return created;
    });
  } catch (err) {
    if (err instanceof LapseUsedError) return fail({ fieldErrors: { lapses: LAPSE_USED } });
    throw err;
  }
  // Bumps updatedAt so the hangar sorts recently worked-on aircraft first.
  await db.update(projects).set({ updatedAt: new Date() }).where(eq(projects.id, projectId));
  if (sentZone && sentZone !== user.timeZone) {
    await db.update(users).set({ timeZone: sentZone }).where(eq(users.id, user.id));
  }

  await logAudit(user.id, "log.create", "log_entry", entry.id, {
    projectId,
    minutes,
    phase,
    photos: photos.length,
    lapses: lapses.length,
  });
  await keepResolutionRight(user.id);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { savedId: entry.id };
}

export async function updateLogEntry(
  _prev: LogEntryState,
  formData: FormData,
): Promise<LogEntryState> {
  const user = await requireUser();
  const entryId = str(formData, "entryId");

  const db = await getDb();
  const attached = await db
    .select({
      id: logEntryLapses.id,
      name: logEntryLapses.name,
      seconds: logEntryLapses.seconds,
      thumbnailUrl: logEntryLapses.thumbnailUrl,
      recordedAt: logEntryLapses.recordedAt,
    })
    .from(logEntryLapses)
    .innerJoin(logEntries, eq(logEntryLapses.entryId, logEntries.id))
    .where(and(eq(logEntries.id, entryId), eq(logEntries.authorId, user.id)));
  const { lapses, error: lapseError } = await pickedLapses(user.id, formData, attached);
  if (lapseError) return { fieldErrors: { lapses: lapseError } };
  const { fieldErrors, minutes, body, photos } = validateLogEntry(formData, lapses);
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const save = () => db.transaction(async (tx) => {
    const [row] = await tx.select({ entry: logEntries, project: projects }).from(projects)
      .innerJoin(logEntries, eq(logEntries.projectId, projects.id))
      .where(and(eq(logEntries.id, entryId), eq(projects.ownerId, user.id)))
      .for("update");
    if (!row || !canEditEntry(user, row.project, row.entry)) return;
    const { projectId, phase } = row.entry;
    const [updated] = await tx.update(logEntries).set({ minutes, body, photos })
      .where(and(
        eq(logEntries.id, entryId),
        exists(tx.select({ id: projects.id }).from(projects).where(and(
          eq(projects.id, projectId),
          eq(projects.ownerId, user.id),
          inArray(projects.status, [...OPEN_STATUSES[phase]]),
        ))),
      )).returning({ id: logEntries.id });
    if (!updated) return;
    await saveLapses(tx, entryId, lapses);
    await logAudit(user.id, "log.update", "log_entry", entryId, {
      projectId, phase, fromMinutes: row.entry.minutes, toMinutes: minutes, photos: photos.length,
      lapses: lapses.length,
    }, tx);
    return projectId;
  });
  let projectId: string | undefined;
  try {
    projectId = await save();
  } catch (err) {
    if (err instanceof LapseUsedError) return { fieldErrors: { lapses: LAPSE_USED } };
    throw err;
  }
  if (!projectId) return { error: "This journal entry is locked right now." };
  await keepResolutionRight(user.id);
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return { savedId: entryId };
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
  await keepResolutionRight(user.id);
  revalidatePath(`/projects/${row.project.id}`);
  revalidatePath("/hangar");
}

const bomInput = z
  .array(z.object({ part: z.string(), qty: z.string(), price: z.string(), link: z.string() }))
  .max(MAX_BOM_ROWS, `${MAX_BOM_ROWS} parts, max.`)
  .transform((drafts) => drafts.filter((d) => !isEmptyDraft(d)))
  .pipe(
    z.array(
      z.custom<Parameters<typeof readDraft>[0]>().transform((draft, ctx): BomRow => {
        const read = readDraft(draft);
        if ("row" in read) return read.row;
        ctx.addIssue({ code: "custom", message: read.error });
        return z.NEVER;
      }),
    ),
  );

/** Replaces the maker's whole parts list. */
export async function saveBom(
  projectId: string,
  input: unknown,
): Promise<{ rows?: BomRow[]; error?: string; rowErrors?: { index: number; message: string }[] }> {
  const user = await requireUser();
  const parsed = bomInput.safeParse(input);
  if (!parsed.success) {
    // Row problems come with the row's place in the list.
    const rowErrors = parsed.error.issues.flatMap((issue) =>
      typeof issue.path[0] === "number" ? [{ index: issue.path[0], message: issue.message }] : [],
    );
    return rowErrors.length ? { rowErrors } : { error: parsed.error.issues[0].message };
  }
  const rows = parsed.data;

  const db = await getDb();
  const saved = await db.transaction(async (tx) => {
    // Holds the project still, so it can't close halfway through.
    const [project] = await tx.select().from(projects).where(eq(projects.id, String(projectId))).for("update");
    if (!project || !canEdit(user, project)) return false;
    const updatedAt = new Date();
    await tx
      .insert(projectBoms)
      .values({ projectId: project.id, rows, updatedAt })
      .onConflictDoUpdate({ target: projectBoms.projectId, set: { rows, updatedAt } });
    // No parts or prices: other staff read the audit log, and the list is private.
    await logAudit(user.id, "bom.save", "project", project.id, undefined, tx);
    return true;
  });
  if (!saved) return { error: "You can't change the parts list on this aircraft." };
  revalidatePath(`/projects/${projectId}`);
  return { rows };
}

const HACKATIME_DISCONNECTED = "Hackatime got disconnected. Reload the page and connect it again.";

/** Links a Hackatime project to the user's aircraft, so all of its time counts. */
export async function linkHackatime(projectId: string, name: string): Promise<{ error?: string }> {
  const user = await requireUser();
  const db = await getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, String(projectId)), eq(projects.ownerId, user.id)))
    .limit(1);
  const locked = { error: "You can't link Hackatime to this aircraft right now." };
  if (!project || !OPEN_STATUSES[logPhaseFor(project.status)].includes(project.status)) return locked;

  let link: Awaited<ReturnType<typeof measureLink>>;
  try {
    const names = await myHackatimeProjects(user.id);
    if (!names) return { error: HACKATIME_DISCONNECTED };
    if (!names.includes(name)) return { error: "That project isn't on your Hackatime anymore." };
    link = await measureLink(user.id, name, project.status);
  } catch (err) {
    console.error("[hackatime] couldn't link", err);
    return { error: "Couldn't reach Hackatime. Give it another try." };
  }
  if (!link) return { error: HACKATIME_DISCONNECTED };

  const row = { ...link, projectId: project.id };
  const problem = await db.transaction(async (tx) => {
    // Holds the project still, so it can't go to a reviewer halfway through.
    const [now] = await tx.select({ status: projects.status }).from(projects).where(eq(projects.id, project.id)).for("update");
    if (now?.status !== project.status) return locked.error;
    const linked = await tx
      .select({ name: projectHackatime.name })
      .from(projectHackatime)
      .where(eq(projectHackatime.projectId, project.id));
    if (linked.length >= MAX_HACKATIME_LINKS) return `${MAX_HACKATIME_LINKS} Hackatime projects per aircraft, max.`;
    const added = await tx.insert(projectHackatime).values(row).onConflictDoNothing().returning({ name: projectHackatime.name });
    if (added.length === 0) return "That Hackatime project is already linked to an aircraft.";
    await logAudit(user.id, "hackatime.link", "project", project.id, { name }, tx);
  });
  if (problem) return { error: problem };
  revalidatePath(`/projects/${project.id}`);
  revalidatePath("/hangar");
  return {};
}

export async function unlinkHackatime(projectId: string, name: string): Promise<{ error?: string }> {
  const user = await requireUser();
  const db = await getDb();
  const removed = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id, status: projects.status })
      .from(projects)
      .where(and(eq(projects.id, String(projectId)), eq(projects.ownerId, user.id)))
      .for("update");
    if (!project) return false;
    const mine = and(eq(projectHackatime.projectId, project.id), eq(projectHackatime.name, String(name)));
    const [row] = await tx.select().from(projectHackatime).where(mine).limit(1);
    if (!row || !canUnlink(row, project.status)) return false;
    await tx.delete(projectHackatime).where(mine);
    await logAudit(user.id, "hackatime.unlink", "project", project.id, { name: row.name }, tx);
    return true;
  });
  if (!removed) return { error: "You can't unlink that right now." };
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/hangar");
  return {};
}

const HACKATIME_FRESH_SECONDS = 120;

/** Brings the linked time up to date. The project page calls it once it's open. */
export async function refreshHackatimeTime(projectId: string): Promise<void> {
  const user = await requireUser();
  const db = await getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, String(projectId)), eq(projects.ownerId, user.id)))
    .limit(1);
  if (!project) return;
  if (await refreshHackatime(project, await listHackatime(project.id), HACKATIME_FRESH_SECONDS)) {
    revalidatePath(`/projects/${project.id}`);
    revalidatePath("/hangar");
  }
}
