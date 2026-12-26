import "server-only";
import { and, asc, count, desc, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { isBannedSql } from "@/lib/db/bans";
import { displayNameSql } from "@/lib/db/names";
import {
  airtableRecords,
  projects,
  reviews,
  submissions,
  users,
  type FlightSubmissionData,
  type Project,
  type Submission,
  type User,
} from "@/lib/db/schema";
import { parseRepoUrl, repoWebUrl } from "@/lib/github";
import { fetchDetails, type HackClubDetails } from "@/lib/hca-details";
import { airtableFields, journalFacts, shipIntro, type AirtableField } from "@/lib/justification";
import type { EntryWithLapses } from "@/lib/lapse-time";
import type { HackatimeRow } from "@/lib/hackatime";
import { reviewableEntries, reviewableHackatime, reviewedHours } from "@/lib/projects";
import { getReviewDetail, reviewHref, type HistoryReview } from "@/lib/reviews";

// Approved reviews become rows in the "YSWS Project Submission" table: one for the
// design, and another for the build. Approving doesn't send anything. An admin
// does, from the approved list (/admin/approved). We never tick "Automation -
// Submit to Unified YSWS". A person checks the row in Airtable and ticks it,
// and that's what submits it to Hack Club.
//
// The row has the maker's legal name, birthday and address. They go from Hack
// Club Auth to Airtable and nowhere else: don't log them, store them, or put
// them in a URL or an error.

// Throttle's base. Ids aren't secret: only the token gets you in.
const BASE_ID = "app1RWwV6FVdA4usk";
const TABLE_ID = "tblefqmIhcVX64OJ6";
const TABLE_URL = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

const TIMEOUT_MS = 15_000;
/** Longer than a try can take, so one that got cut off can be tried again. */
const STUCK_MINUTES = 3;

export function airtableEnabled(): boolean {
  return !!process.env.AIRTABLE_TOKEN;
}

export function airtableRecordUrl(recordId: string): string {
  return `https://airtable.com/${BASE_ID}/${TABLE_ID}/${recordId}`;
}

/** Something staff can fix. The message is shown to admins, so no personal details. */
class AirtableProblem extends Error {
  constructor(
    message: string,
    /** True when the next one would fail the same way. */
    readonly affectsAll = false,
  ) {
    super(message);
  }
}

// ---- Airtable's API ---------------------------------------------------------

type Fields = Record<string, string | number | { url: string }[]>;

const errorSchema = z.object({
  error: z.union([z.string(), z.object({ type: z.string(), message: z.string().nullish() })]),
});
const recordSchema = z.object({ id: z.string() });
const listSchema = z.object({ records: z.array(recordSchema) });

async function call(url: string, init?: { method: "POST"; fields: Fields }): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? "GET",
      headers: {
        authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`,
        ...(init ? { "content-type": "application/json" } : {}),
      },
      body: init && JSON.stringify({ fields: init.fields }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AirtableProblem("Couldn't reach Airtable. Try again in a minute.", true);
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body;

  if (res.status === 401) throw new AirtableProblem("Airtable didn't accept our token. Check AIRTABLE_TOKEN.", true);
  if (res.status === 403 || res.status === 404) {
    throw new AirtableProblem("Our Airtable token can't use the Throttle base. Check what it has access to.", true);
  }
  if (res.status === 429 || res.status >= 500) {
    throw new AirtableProblem("Airtable is busy or down. Try again in a minute.", true);
  }
  // Airtable's message can quote what we sent, so only say which columns it names.
  const parsed = errorSchema.safeParse(body);
  const error = parsed.success ? parsed.data.error : null;
  const type = typeof error === "string" ? error : (error?.type ?? `HTTP ${res.status}`);
  const message = typeof error === "string" ? "" : (error?.message ?? "");
  const columns = Object.keys(init?.fields ?? {}).filter((name) => message.includes(name));
  throw new AirtableProblem(
    `Airtable refused it: ${type}${columns.length ? ` (${columns.map((c) => `"${c}"`).join(", ")})` : ""}.`,
  );
}

/** The row an earlier try made, if it was cut off before we heard back. */
async function findRow(submissionId: string, projectId: string, kind: Submission["kind"]): Promise<string | null> {
  const column = "{Justification - Additional Justification}";
  const query = new URLSearchParams({
    // This column has the link to the review. No digit may follow it, or project 1 would match
    // 12. The design and the build share the link, so the first line has to match too. Rows from
    // before the link had the project's number have the submission's id instead.
    filterByFormula: `OR(AND(FIND("${shipIntro(kind)}", ${column}), REGEX_MATCH(${column} & "", "${reviewHref(projectId)}([^0-9]|$)")), FIND("${submissionId}", ${column}))`,
    maxRecords: "1",
    "fields[]": "Code URL",
  });
  const found = listSchema.safeParse(await call(`${TABLE_URL}?${query}`));
  if (!found.success) throw new AirtableProblem("Airtable sent back something we couldn't read.");
  return found.data.records[0]?.id ?? null;
}

async function createRow(fields: Fields): Promise<string> {
  const made = recordSchema.safeParse(await call(TABLE_URL, { method: "POST", fields }));
  if (!made.success) throw new AirtableProblem("Airtable sent back something we couldn't read.");
  return made.data.id;
}

// ---- What goes in a row -----------------------------------------------------

/**
 * The reviewer's part of the row: hours and why. Null unless the review was
 * approved, since nothing else goes to Airtable.
 */
export function reviewFields(
  review: HistoryReview,
  { reviews, entries, hackatime }: { reviews: HistoryReview[]; entries: EntryWithLapses[]; hackatime: HackatimeRow[] },
): AirtableField[] | null {
  if (review.result !== "approved") return null;
  const claimed = reviewableEntries(entries, { kind: review.kind, createdAt: review.submittedAt });
  const design = reviews.find((r) => r.kind === "design" && r.result === "approved");
  return airtableFields(review, {
    facts: journalFacts(claimed, reviewableHackatime(hackatime, review), `${appUrl()}/projects/${review.projectId}`),
    sentBack: reviews.filter((r) => r.kind === review.kind && r.result === "returned" && r.createdAt < review.createdAt).length,
    design:
      review.kind === "flight" && design
        ? { hours: reviewedHours(design), approvedAt: design.createdAt }
        : null,
    reviewUrl: `${appUrl()}${reviewHref(review.projectId)}`,
  });
}

/** Uploads are stored as paths, and Airtable needs a full link. */
const fullUrl = (url: string) => new URL(url, appUrl()).toString();

/** The finished photo for a build and the cover for a design, or else a journal photo. No GIFs: Hack Club doesn't take them. */
function pickScreenshot(project: Project, submission: Submission, entries: EntryWithLapses[]): string | null {
  const final = submission.kind === "flight" ? (submission.data as FlightSubmissionData).finalPhotoUrl : null;
  const photos = [final, project.coverUrl, ...reviewableEntries(entries, submission).flatMap((e) => e.photos)]
    .filter((url): url is string => !!url)
    .map(fullUrl);
  const ofType = (type: RegExp) => photos.find((url) => type.test(new URL(url).pathname));
  // Not everything can open HEIC, so it's the last choice.
  return ofType(/\.(jpe?g|png|webp)$/i) ?? ofType(/\.heic$/i) ?? null;
}

function legalName(details: HackClubDetails, user: Pick<User, "name">) {
  if (details.name) return details.name;
  const [first = "", ...rest] = user.name.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

/** Columns that come from the maker's Hack Club account. Only ever read while sending. */
export const PERSONAL_COLUMNS = [
  "First Name",
  "Last Name",
  "Address (Line 1)",
  "Address (Line 2)",
  "City",
  "State / Province",
  "Country",
  "ZIP / Postal Code",
  "Birthday",
] as const;

/** Everything in a row except the personal columns. Sending and the preview both use it, so they can't differ. */
async function projectPart(submissionId: string, reviewId: string) {
  const detail = await getReviewDetail(submissionId, false);
  const review = detail?.history.find((r) => r.id === reviewId);
  const fromReview = detail && review && reviewFields(review, { ...detail, reviews: detail.history });
  if (!detail || !fromReview) throw new AirtableProblem("Only approved reviews go to Airtable.");
  const { project, submission } = detail;

  const repo = parseRepoUrl(project.repoUrl);
  if (!repo) throw new AirtableProblem("The project has no GitHub repo.");
  const screenshot = pickScreenshot(project, submission, detail.entries);
  if (!screenshot) throw new AirtableProblem("The project has no picture Airtable can use. It can't be a GIF.");

  const db = await getDb();
  const [maker] = await db
    .select({ id: users.id, hcaId: users.hcaId, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, project.ownerId))
    .limit(1);

  const fields: AirtableField[] = [
    { name: "Code URL", value: repoWebUrl(repo) },
    {
      name: "Playable URL",
      // A design has nothing to try yet, so it's the repo. A build has its video.
      value:
        submission.kind === "flight"
          ? fullUrl((submission.data as FlightSubmissionData).videoUrl)
          : repoWebUrl(repo),
    },
    { name: "Description", value: project.pitch },
    { name: "GitHub Username", value: repo.owner },
    { name: "Email", value: maker.email },
    ...fromReview,
  ].filter((f) => f.value !== "");
  return { fields, screenshot, maker, hours: Math.round(reviewedHours(review) * 100) / 100 };
}

async function buildRow(submissionId: string, reviewId: string): Promise<Fields> {
  const { fields, screenshot, maker, hours } = await projectPart(submissionId, reviewId);

  const found = await fetchDetails(maker).catch(() => {
    throw new AirtableProblem("Couldn't get the maker's details from Hack Club. Try again in a minute.", true);
  });
  if (found.status === "not_shared") {
    throw new AirtableProblem(
      "The maker hasn't shared their birthday and address. Ask them to sign in to Throttle again, then send it.",
    );
  }
  if (found.status === "no_address") {
    throw new AirtableProblem("The maker has no address on their Hack Club account. Ask them to add one, then send it again.");
  }
  const { address, birthday } = found.details;
  const name = legalName(found.details, maker);
  const personal: Record<(typeof PERSONAL_COLUMNS)[number], string> = {
    "First Name": name.first,
    "Last Name": name.last,
    "Address (Line 1)": address.line1,
    "Address (Line 2)": address.line2,
    City: address.city,
    "State / Province": address.region,
    Country: address.country,
    "ZIP / Postal Code": address.postalCode,
    Birthday: birthday,
  };

  return {
    ...Object.fromEntries(fields.map((f) => [f.name, f.value])),
    ...Object.fromEntries(Object.entries(personal).filter(([, value]) => value !== "")),
    // The one number column.
    "Optional - Override Hours Spent": hours,
    Screenshot: [{ url: screenshot }],
  };
}

export type RowPreview = { fields: AirtableField[]; screenshot: string } | { problem: string };

/** What sending an approved review would put in Airtable, without the personal columns. */
export async function previewRow(submissionId: string, reviewId: string): Promise<RowPreview> {
  try {
    const { fields, screenshot } = await projectPart(submissionId, reviewId);
    return { fields, screenshot };
  } catch (err) {
    if (err instanceof AirtableProblem) return { problem: err.message };
    throw err;
  }
}

// ---- Sending ----------------------------------------------------------------

/**
 * Sends an approved review to Airtable, unless it's already there or on its way.
 * Never throws: if it doesn't work, the reason is saved and shown on the approved
 * list. False means there's no point trying another one right now.
 */
export async function sendToAirtable(reviewId: string, adminId: string): Promise<boolean> {
  if (!airtableEnabled()) return false;
  try {
    const db = await getDb();
    const [review] = await db
      .select({ submissionId: reviews.submissionId, projectId: reviews.projectId, kind: submissions.kind })
      .from(reviews)
      .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
      .where(and(eq(reviews.id, reviewId), eq(reviews.result, "approved")))
      .limit(1);
    if (!review) return true;

    // Only one try at a time gets past this.
    const [started] = await db
      .insert(airtableRecords)
      .values({ reviewId, startedAt: sql`now()` })
      .onConflictDoUpdate({
        target: airtableRecords.reviewId,
        set: { startedAt: sql`now()` },
        setWhere: and(
          isNull(airtableRecords.recordId),
          or(
            isNull(airtableRecords.startedAt),
            lt(airtableRecords.startedAt, sql`now() - ${sql.raw(`interval '${STUCK_MINUTES} minutes'`)}`),
          ),
        ),
      })
      .returning({ reviewId: airtableRecords.reviewId });
    if (!started) return true;

    let recordId: string | null = null;
    let problem: string | null = null;
    let carryOn = true;
    try {
      recordId =
        (await findRow(review.submissionId, review.projectId, review.kind)) ??
        (await createRow(await buildRow(review.submissionId, reviewId)));
    } catch (err) {
      if (!(err instanceof AirtableProblem)) console.error("[airtable] couldn't send a review", err);
      problem = err instanceof AirtableProblem ? err.message : "Something went wrong on our side. Try again.";
      carryOn = !(err instanceof AirtableProblem && err.affectsAll);
    }

    await db
      .update(airtableRecords)
      .set({ recordId, problem, startedAt: null, sentAt: recordId ? sql`now()` : null })
      .where(eq(airtableRecords.reviewId, reviewId));
    await logAudit(adminId, recordId ? "airtable.sent" : "airtable.failed", "review", reviewId, {
      projectId: review.projectId,
      ...(recordId ? { recordId } : { reason: problem }),
    });
    return carryOn;
  } catch (err) {
    console.error("[airtable] couldn't save how sending went", err);
    return false;
  }
}

/** Most that "Send all" does in one go, so the request doesn't time out. */
export const SEND_ALL_MAX = 20;

/** Sends what's on the approved list, oldest first. */
export async function sendAllToAirtable(adminId: string): Promise<void> {
  // Ones from banned people are left for someone to look at.
  const waiting = (await listApproved("to_send")).filter((r) => !r.ownerBanned);
  for (const { reviewId } of waiting.slice(0, SEND_ALL_MAX)) {
    if (!(await sendToAirtable(reviewId, adminId))) return;
  }
}

// ---- The approved list ------------------------------------------------------

export const APPROVED_FILTERS = [
  { key: "to_send", label: "To send" },
  { key: "sent", label: "In Airtable" },
  { key: "all", label: "All" },
] as const;

export type ApprovedFilter = (typeof APPROVED_FILTERS)[number]["key"];

export function parseApprovedFilter(value: string | string[] | undefined): ApprovedFilter {
  return APPROVED_FILTERS.find((f) => f.key === value)?.key ?? "to_send";
}

export type ApprovedRow = {
  reviewId: string;
  submissionId: string;
  projectId: string;
  title: string;
  kind: Submission["kind"];
  /** Display name. */
  ownerName: string;
  hoursSubmitted: number;
  hoursOverride: number | null;
  approvedAt: Date;
  recordId: string | null;
  /** Why the last try didn't work. Null when it was never tried. */
  problem: string | null;
  ownerBanned: boolean;
};

const notSent = isNull(airtableRecords.recordId);

/** Every approved review. "To send" is oldest first; the others newest first. */
export async function listApproved(filter: ApprovedFilter): Promise<ApprovedRow[]> {
  const db = await getDb();
  return db
    .select({
      reviewId: reviews.id,
      submissionId: submissions.id,
      projectId: projects.id,
      title: projects.title,
      kind: submissions.kind,
      ownerName: displayNameSql<string>(users),
      hoursSubmitted: reviews.hoursSubmitted,
      hoursOverride: reviews.hoursOverride,
      approvedAt: reviews.createdAt,
      recordId: airtableRecords.recordId,
      problem: airtableRecords.problem,
      ownerBanned: isBannedSql(users.id),
    })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .innerJoin(users, eq(projects.ownerId, users.id))
    .leftJoin(airtableRecords, eq(airtableRecords.reviewId, reviews.id))
    .where(
      and(
        eq(reviews.result, "approved"),
        filter === "to_send" ? notSent : undefined,
        filter === "sent" ? isNotNull(airtableRecords.recordId) : undefined,
      ),
    )
    .orderBy(filter === "to_send" ? asc(reviews.createdAt) : desc(reviews.createdAt));
}

export async function countToSend(): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(reviews)
    .leftJoin(airtableRecords, eq(airtableRecords.reviewId, reviews.id))
    .where(and(eq(reviews.result, "approved"), notSent));
  return row?.n ?? 0;
}
