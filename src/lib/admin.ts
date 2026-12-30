import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  like,
  ne,
  not,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/lib/db";
import { isBannedSql, isShadowBannedSql } from "@/lib/db/bans";
import { hackatimeMinutesSql } from "@/lib/db/hackatime";
import { displayNameSql } from "@/lib/db/names";
import {
  auditLog,
  deletedProjects,
  logEntries,
  projectShadowBans,
  projects,
  reviews,
  submissions,
  userBans,
  users,
  type Project,
  type Review,
  type Submission,
  type User,
} from "@/lib/db/schema";
import { grantSent } from "@/lib/reviews";
import type { ProjectStatus } from "@/lib/status";

// Admin pages check requireAdmin() before loading these queries.

export const PAGE_SIZE = 50;

type Param = string | string[] | undefined;

function first(value: Param): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parsePage(value: Param): number {
  const n = Number(first(value));
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function parseQuery(value: Param): string {
  return (first(value) ?? "").trim().slice(0, 100);
}

/** ILIKE pattern that treats the search as literal text. */
function contains(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

const owner = alias(users, "owner");
const actor = alias(users, "actor");
const reviewer = alias(users, "reviewer");
const targetUser = alias(users, "target_user");

const secondsSince = (col: SQLWrapper) =>
  sql<number>`extract(epoch from (now() - ${col}))`.mapWith(Number);

// ---- Overview ----------------------------------------------------------------

export type OverviewStats = {
  pendingDesign: number;
  pendingFlight: number;
  /** Longest wait across both queues, or null when both are empty. */
  oldestSeconds: number | null;
  makers: number;
  airborne: number;
};

export async function getOverviewStats(): Promise<OverviewStats> {
  const db = await getDb();
  const [[pending], [people], [aircraft]] = await Promise.all([
    db
      .select({
        design: sql<number>`count(*) filter (where ${submissions.kind} = 'design')`.mapWith(Number),
        flight: sql<number>`count(*) filter (where ${submissions.kind} = 'flight')`.mapWith(Number),
        oldest: sql<number | null>`max(extract(epoch from (now() - ${submissions.createdAt})))`.mapWith(
          Number,
        ),
      })
      .from(submissions)
      .where(eq(submissions.status, "pending")),
    db.select({ n: count() }).from(users).where(eq(users.role, "maker")),
    db.select({ n: count() }).from(projects).where(eq(projects.status, "airborne")),
  ]);

  return {
    pendingDesign: pending?.design ?? 0,
    pendingFlight: pending?.flight ?? 0,
    oldestSeconds: pending?.oldest ?? null,
    makers: people?.n ?? 0,
    airborne: aircraft?.n ?? 0,
  };
}

export type PendingRow = {
  id: string;
  projectId: string;
  kind: Submission["kind"];
  title: string;
  makerName: string;
  waitingSeconds: number;
};

/** Oldest pending submissions across both queues. */
export async function listOldestPending(limit = 5): Promise<PendingRow[]> {
  const db = await getDb();
  return db
    .select({
      id: submissions.id,
      projectId: projects.id,
      kind: submissions.kind,
      title: projects.title,
      makerName: displayNameSql<string>(owner),
      waitingSeconds: secondsSince(submissions.createdAt),
    })
    .from(submissions)
    .innerJoin(projects, eq(submissions.projectId, projects.id))
    .innerJoin(owner, eq(projects.ownerId, owner.id))
    .where(eq(submissions.status, "pending"))
    .orderBy(asc(submissions.createdAt))
    .limit(limit);
}

// ---- Grants ------------------------------------------------------------------

export const GRANT_FILTERS = [
  { key: "to_send", label: "To send" },
  { key: "sent", label: "Sent" },
  { key: "all", label: "All" },
] as const;

export type GrantFilter = (typeof GRANT_FILTERS)[number]["key"];

export function parseGrantFilter(value: Param): GrantFilter {
  const v = first(value);
  return GRANT_FILTERS.some((f) => f.key === v) ? (v as GrantFilter) : "to_send";
}

export type GrantRow = {
  reviewId: string;
  projectId: string;
  title: string;
  /** Display name. */
  ownerName: string;
  /** Staff only: needed to send the grant. */
  ownerLegalName: string;
  ownerEmail: string;
  hoursSubmitted: number;
  hoursOverride: number | null;
  tier: number;
  tierOverride: number | null;
  grantCents: number;
  approvedAt: Date;
  sent: boolean;
  ownerNumber: number;
  ownerBanned: boolean;
};

/** Every approved Design Review. "To send" is oldest first; the others newest first. */
export async function listGrants(filter: GrantFilter): Promise<GrantRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      reviewId: reviews.id,
      projectId: projects.id,
      title: projects.title,
      ownerName: displayNameSql<string>(owner),
      ownerLegalName: owner.name,
      ownerEmail: owner.email,
      ownerNumber: owner.number,
      ownerBanned: isBannedSql(owner.id),
      hoursSubmitted: reviews.hoursSubmitted,
      hoursOverride: reviews.hoursOverride,
      tier: reviews.tier,
      tierOverride: reviews.tierOverride,
      grantCents: reviews.grantCents,
      approvedAt: reviews.createdAt,
      sent: grantSent,
    })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .innerJoin(owner, eq(projects.ownerId, owner.id))
    .where(
      and(
        eq(reviews.result, "approved"),
        eq(submissions.kind, "design"),
        filter === "to_send" ? and(gt(reviews.grantCents, 0), not(grantSent)) : undefined,
        filter === "sent" ? grantSent : undefined,
      ),
    )
    .orderBy(filter === "to_send" ? asc(reviews.createdAt) : desc(reviews.createdAt));

  return rows.map((r) => ({ ...r, sent: r.sent === true }));
}

// ---- Past reviews ------------------------------------------------------------

export const PAST_REVIEW_FILTERS = [
  { key: "all", label: "All" },
  { key: "approved", label: "Approved" },
  { key: "returned", label: "Sent back" },
  { key: "rejected", label: "Rejected" },
] as const;

export type PastReviewFilter = (typeof PAST_REVIEW_FILTERS)[number]["key"];

export function parsePastReviewFilter(value: Param): PastReviewFilter {
  return PAST_REVIEW_FILTERS.find((f) => f.key === first(value))?.key ?? "all";
}

export type PastReview = Pick<
  Review,
  | "id"
  | "submissionId"
  | "projectId"
  | "result"
  | "hoursSubmitted"
  | "hoursOverride"
  | "tier"
  | "tierOverride"
  | "grantCents"
  | "fuel"
  | "justification"
  | "technicalFeatures"
  | "hoursChangeReason"
  | "feedback"
  | "createdAt"
> & {
  kind: Submission["kind"];
  title: string;
  /** Display names. */
  ownerName: string;
  ownerNumber: number;
  reviewerName: string | null;
};

/** Every decided review, newest first. */
export async function listPastReviews(opts: {
  filter: PastReviewFilter;
  q: string;
  page: number;
}): Promise<Paged<PastReview>> {
  const db = await getDb();
  const pattern = contains(opts.q);
  const where = and(
    opts.filter === "all" ? undefined : eq(reviews.result, opts.filter),
    opts.q
      ? or(
          ilike(projects.title, pattern),
          ilike(owner.name, pattern),
          ilike(owner.displayName, pattern),
          ilike(owner.email, pattern),
          ilike(reviewer.name, pattern),
          ilike(reviewer.displayName, pattern),
        )
      : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: reviews.id,
        submissionId: reviews.submissionId,
        kind: submissions.kind,
        result: reviews.result,
        hoursSubmitted: reviews.hoursSubmitted,
        hoursOverride: reviews.hoursOverride,
        tier: reviews.tier,
        tierOverride: reviews.tierOverride,
        grantCents: reviews.grantCents,
        fuel: reviews.fuel,
        justification: reviews.justification,
        technicalFeatures: reviews.technicalFeatures,
        hoursChangeReason: reviews.hoursChangeReason,
        feedback: reviews.feedback,
        createdAt: reviews.createdAt,
        projectId: projects.id,
        title: projects.title,
        ownerName: displayNameSql<string>(owner),
        ownerNumber: owner.number,
        reviewerName: displayNameSql<string | null>(reviewer),
      })
      .from(reviews)
      .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
      .innerJoin(projects, eq(reviews.projectId, projects.id))
      .innerJoin(owner, eq(projects.ownerId, owner.id))
      .leftJoin(reviewer, eq(reviews.reviewerId, reviewer.id))
      .where(where)
      .orderBy(desc(reviews.createdAt), asc(reviews.id))
      .limit(PAGE_SIZE)
      .offset((opts.page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(reviews)
      .innerJoin(projects, eq(reviews.projectId, projects.id))
      .innerJoin(owner, eq(projects.ownerId, owner.id))
      .leftJoin(reviewer, eq(reviews.reviewerId, reviewer.id))
      .where(where),
  ]);

  return paged(rows, totals?.n ?? 0, opts.page);
}

// ---- Projects ----------------------------------------------------------------

/** Underline tabs. Some cover both the design and flight variant of a status. */
export const PROJECT_FILTERS: { key: string; label: string; statuses: ProjectStatus[] | null }[] = [
  { key: "all", label: "All", statuses: null },
  { key: "drafting", label: "Drafting", statuses: ["drafting"] },
  { key: "in_review", label: "In review", statuses: ["design_review", "flight_review"] },
  { key: "parts_funded", label: "Funded", statuses: ["parts_funded"] },
  { key: "airborne", label: "Airborne", statuses: ["airborne"] },
  { key: "returned", label: "Returned", statuses: ["design_returned", "flight_returned"] },
  { key: "rejected", label: "Rejected", statuses: ["rejected"] },
  { key: "shadow_banned", label: "Shadow banned", statuses: null },
  // Its own list, from listDeletedProjects().
  { key: "deleted", label: "Deleted", statuses: null },
];

const ALL_STATUSES: readonly ProjectStatus[] = [
  "drafting",
  "design_review",
  "design_returned",
  "parts_funded",
  "flight_review",
  "flight_returned",
  "airborne",
  "rejected",
];

export type ProjectFilter = { key: string; statuses: ProjectStatus[] | null };

/** A tab key, or any single project_status value. Anything else means All. */
export function parseProjectFilter(value: Param): ProjectFilter {
  const v = first(value);
  const tab = PROJECT_FILTERS.find((f) => f.key === v);
  if (tab) return { key: tab.key, statuses: tab.statuses };
  if (v && (ALL_STATUSES as readonly string[]).includes(v)) {
    return { key: v, statuses: [v as ProjectStatus] };
  }
  return { key: "all", statuses: null };
}

const phaseMinutes = (phase: "design" | "build") =>
  sql<number>`(select coalesce(sum(${logEntries.minutes}), 0) from ${logEntries}
    where ${logEntries.projectId} = ${projects.id} and ${logEntries.phase} = ${phase})
    + ${hackatimeMinutesSql(projects.id, phase)}`.mapWith(Number);

export type AdminProjectRow = Pick<
  Project,
  "id" | "title" | "category" | "tier" | "status" | "updatedAt"
> & {
  ownerNumber: number;
  ownerName: string;
  ownerEmail: string;
  designMinutes: number;
  buildMinutes: number;
  shadowBanned: boolean;
};

const projectRow = {
  id: projects.id,
  title: projects.title,
  category: projects.category,
  tier: projects.tier,
  status: projects.status,
  updatedAt: projects.updatedAt,
  ownerNumber: owner.number,
  ownerName: displayNameSql<string>(owner),
  ownerEmail: owner.email,
  designMinutes: phaseMinutes("design"),
  buildMinutes: phaseMinutes("build"),
  shadowBanned: isShadowBannedSql(projects.id),
};

export type AdminProject = AdminProjectRow &
  Pick<Project, "pitch" | "coverUrl" | "repoUrl" | "createdAt"> & {
    ownerBanned: boolean;
    /** The newest submission, to open its review. */
    submissionId: string | null;
  };

export async function getAdminProject(id: string): Promise<AdminProject | null> {
  const db = await getDb();
  const [row] = await db
    .select({
      ...projectRow,
      pitch: projects.pitch,
      coverUrl: projects.coverUrl,
      repoUrl: projects.repoUrl,
      createdAt: projects.createdAt,
      ownerBanned: isBannedSql(owner.id),
      submissionId: sql<string | null>`(select ${submissions.id} from ${submissions}
        where ${submissions.projectId} = ${projects.id} order by ${submissions.createdAt} desc limit 1)`,
    })
    .from(projects)
    .innerJoin(owner, eq(projects.ownerId, owner.id))
    .where(eq(projects.id, id))
    .limit(1);
  return row ?? null;
}

export type Paged<T> = { rows: T[]; total: number; page: number; pageCount: number };

export function paged<T>(rows: T[], total: number, page: number): Paged<T> {
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function listAllProjects(opts: {
  statuses: ProjectStatus[] | null;
  shadowBanned?: boolean;
  q: string;
  page: number;
}): Promise<Paged<AdminProjectRow>> {
  const db = await getDb();
  const pattern = contains(opts.q);
  const where = and(
    opts.statuses ? inArray(projects.status, opts.statuses) : undefined,
    opts.shadowBanned ? isShadowBannedSql(projects.id) : undefined,
    opts.q
      ? or(
          ilike(projects.title, pattern),
          ilike(owner.name, pattern),
          ilike(owner.displayName, pattern),
          ilike(owner.email, pattern),
        )
      : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db
      .select(projectRow)
      .from(projects)
      .innerJoin(owner, eq(projects.ownerId, owner.id))
      .where(where)
      .orderBy(desc(projects.updatedAt), asc(projects.id))
      .limit(PAGE_SIZE)
      .offset((opts.page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(projects)
      .innerJoin(owner, eq(projects.ownerId, owner.id))
      .where(where),
  ]);

  return paged(rows, totals?.n ?? 0, opts.page);
}

/** Why a project is shadow banned, who did it and when. Null when it isn't. */
export async function getShadowBan(projectId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      reason: projectShadowBans.reason,
      byName: displayNameSql<string>(actor),
      createdAt: projectShadowBans.createdAt,
    })
    .from(projectShadowBans)
    .innerJoin(actor, eq(projectShadowBans.bannedById, actor.id))
    .where(eq(projectShadowBans.projectId, projectId))
    .limit(1);
  return row ?? null;
}

// ---- Deleted projects --------------------------------------------------------

const deletedRow = {
  id: deletedProjects.projectId,
  title: deletedProjects.title,
  category: deletedProjects.category,
  status: deletedProjects.status,
  minutes: deletedProjects.minutes,
  reason: deletedProjects.reason,
  deletedAt: deletedProjects.deletedAt,
  deletedByName: displayNameSql<string>(actor),
  ownerNumber: owner.number,
  ownerName: displayNameSql<string>(owner),
  ownerEmail: owner.email,
};

/** Newest first. */
export async function listDeletedProjects(opts: { q: string; page: number }) {
  const db = await getDb();
  const pattern = contains(opts.q);
  const where = opts.q
    ? or(
        ilike(deletedProjects.title, pattern),
        ilike(owner.name, pattern),
        ilike(owner.displayName, pattern),
        ilike(owner.email, pattern),
      )
    : undefined;

  const [rows, [totals]] = await Promise.all([
    db
      .select(deletedRow)
      .from(deletedProjects)
      .innerJoin(owner, eq(deletedProjects.ownerId, owner.id))
      .innerJoin(actor, eq(deletedProjects.deletedById, actor.id))
      .where(where)
      .orderBy(desc(deletedProjects.deletedAt), asc(deletedProjects.projectId))
      .limit(PAGE_SIZE)
      .offset((opts.page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(deletedProjects)
      .innerJoin(owner, eq(deletedProjects.ownerId, owner.id))
      .where(where),
  ]);

  return paged(rows, totals?.n ?? 0, opts.page);
}

export type DeletedProjectRow = Awaited<ReturnType<typeof listDeletedProjects>>["rows"][number];

/** A deleted project with its copy, and the names of the people in it. */
export async function getDeletedProject(id: string) {
  const db = await getDb();
  const [row] = await db
    .select({ ...deletedRow, tier: deletedProjects.tier, ownerBanned: isBannedSql(owner.id), snapshot: deletedProjects.snapshot })
    .from(deletedProjects)
    .innerJoin(owner, eq(deletedProjects.ownerId, owner.id))
    .innerJoin(actor, eq(deletedProjects.deletedById, actor.id))
    .where(eq(deletedProjects.projectId, id))
    .limit(1);
  if (!row) return null;

  const { reviews: reviewed, notes, shadowBan, staffPick } = row.snapshot;
  const ids = [
    ...reviewed.map((r) => r.reviewerId),
    ...notes.map((n) => n.authorId),
    ...(shadowBan ? [shadowBan.bannedById] : []),
    ...(staffPick ? [staffPick.pickedById] : []),
  ];
  const people = ids.length
    ? await db.select({ id: users.id, name: displayNameSql<string>(users) }).from(users).where(inArray(users.id, ids))
    : [];
  return { ...row, names: new Map(people.map((p) => [p.id, p.name])) };
}

export type DeletedProject = NonNullable<Awaited<ReturnType<typeof getDeletedProject>>>;

// ---- Users -------------------------------------------------------------------

export const USER_FILTERS = [
  { key: "all", label: "All" },
  { key: "staff", label: "Reviewers and admins" },
  { key: "banned", label: "Banned" },
] as const;

export type UserFilter = (typeof USER_FILTERS)[number]["key"];

export function parseUserFilter(value: Param): UserFilter {
  return USER_FILTERS.find((f) => f.key === first(value))?.key ?? "all";
}

export type AdminUserRow = Pick<
  User,
  "id" | "number" | "email" | "slackId" | "idvStatus" | "newToHackClub" | "role" | "fuel" | "createdAt"
> & {
  displayName: string;
  /** Staff only: needed to send grants. */
  legalName: string;
  aircraft: number;
  banned: boolean;
};

export async function listUsers(opts: {
  filter: UserFilter;
  q: string;
  page: number;
}): Promise<Paged<AdminUserRow>> {
  const db = await getDb();
  const pattern = contains(opts.q);
  const where = and(
    opts.filter === "staff" ? ne(users.role, "maker") : undefined,
    opts.filter === "banned" ? isNotNull(userBans.userId) : undefined,
    opts.q
      ? or(
          ilike(users.name, pattern),
          ilike(users.displayName, pattern),
          ilike(users.email, pattern),
          ilike(users.slackId, pattern),
        )
      : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: users.id,
        number: users.number,
        displayName: displayNameSql<string>(users),
        legalName: users.name,
        idvStatus: users.idvStatus,
        newToHackClub: users.newToHackClub,
        email: users.email,
        slackId: users.slackId,
        role: users.role,
        fuel: users.fuel,
        createdAt: users.createdAt,
        // Without a join in the query, Drizzle drops the table names in here and it counts nothing.
        aircraft: sql<number>`(select count(*) from ${projects} where ${projects.ownerId} = ${users.id})`.mapWith(
          Number,
        ),
        banned: sql<boolean>`${userBans.userId} is not null`,
      })
      .from(users)
      .leftJoin(userBans, eq(userBans.userId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt), asc(users.id))
      .limit(PAGE_SIZE)
      .offset((opts.page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(users)
      .leftJoin(userBans, eq(userBans.userId, users.id))
      .where(where),
  ]);

  return paged(rows, totals?.n ?? 0, opts.page);
}

// ---- Activity ----------------------------------------------------------------

export type ActivityRow = {
  id: string;
  createdAt: Date;
  action: string;
  targetType: string;
  targetId: string;
  meta: Record<string, unknown> | null;
  actorName: string | null;
  /** The project the entry is about, when there is one. */
  projectId: string | null;
  projectTitle: string | null;
  /** Set when the target is a user. */
  targetUserName: string | null;
  targetUserNumber: number | null;
};

/** Project the entry points at: the target itself, or meta.projectId. */
const auditProjectId = sql`coalesce(
  case when ${auditLog.targetType} = 'project' then ${auditLog.targetId} end,
  ${auditLog.meta}->>'projectId'
)`;

export const ACTIVITY_FILTERS: { key: string; label: string; actions: string[] | null }[] = [
  { key: "all", label: "All", actions: null },
  { key: "reviews", label: "Reviews", actions: ["submission.", "review.", "airtable."] },
  { key: "grants", label: "Grants", actions: ["grant."] },
  { key: "orders", label: "Orders", actions: ["order."] },
  { key: "projects", label: "Projects", actions: ["project.", "log.", "hackatime."] },
  { key: "users", label: "Users", actions: ["user.", "note.", "slack."] },
];

export function parseActivityFilter(value: Param) {
  return ACTIVITY_FILTERS.find((f) => f.key === first(value)) ?? ACTIVITY_FILTERS[0];
}

/** The audit log, newest first. `userId` keeps what someone did and what was done to them. */
export async function listActivity(opts: {
  page: number;
  pageSize?: number;
  actions?: string[] | null;
  userId?: string;
}): Promise<Paged<ActivityRow>> {
  const db = await getDb();
  const size = opts.pageSize ?? PAGE_SIZE;
  const where = and(
    opts.actions ? or(...opts.actions.map((prefix) => like(auditLog.action, `${prefix}%`))) : undefined,
    opts.userId
      ? or(
          eq(auditLog.actorId, opts.userId),
          and(eq(auditLog.targetType, "user"), eq(auditLog.targetId, opts.userId)),
        )
      : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: auditLog.id,
        createdAt: auditLog.createdAt,
        action: auditLog.action,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        meta: auditLog.meta,
        actorName: displayNameSql<string | null>(actor),
        projectId: projects.id,
        projectTitle: projects.title,
        targetUserName: displayNameSql<string | null>(targetUser),
        targetUserNumber: targetUser.number,
      })
      .from(auditLog)
      .leftJoin(actor, eq(auditLog.actorId, actor.id))
      .leftJoin(projects, eq(projects.id, auditProjectId))
      .leftJoin(
        targetUser,
        and(eq(auditLog.targetType, "user"), eq(auditLog.targetId, targetUser.id)),
      )
      .where(where)
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(size)
      .offset((opts.page - 1) * size),
    db.select({ n: count() }).from(auditLog).where(where),
  ]);

  const total = totals?.n ?? 0;
  return { rows, total, page: opts.page, pageCount: Math.max(1, Math.ceil(total / size)) };
}
