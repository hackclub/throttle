import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { BomRow } from "../bom";
import type { SellerOption, SourcingProblem } from "../sourcing/types";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const userRole = pgEnum("user_role", ["maker", "reviewer", "admin"]);

export const aircraftCategory = pgEnum("aircraft_category", [
  "drone",
  "rc_plane",
  "glider",
  "helicopter",
  "rocket",
  "blimp",
  "ornithopter",
  "other",
]);

export const projectStatus = pgEnum("project_status", [
  "drafting",
  "design_review",
  "design_returned",
  "parts_funded",
  "flight_review",
  "flight_returned",
  "airborne",
  "rejected",
]);

export const logPhase = pgEnum("log_phase", ["design", "build"]);

export const submissionKind = pgEnum("submission_kind", ["design", "flight"]);

export const submissionStatus = pgEnum("submission_status", [
  "pending",
  "approved",
  "returned",
  "rejected",
  // Taken back by the maker before anyone decided it, so it has no review.
  "unshipped",
]);

export const reviewResult = pgEnum("review_result", [
  "approved",
  "returned",
  "rejected",
]);

export type DesignSubmissionData = {
  /** What the maker says it costs. Missing on submissions from before this was asked. */
  costCents?: number;
  /** Missing when the repo had no bom.csv at the time. */
  bomUrl?: string;
  // The form used to ask for these, so only older submissions have them.
  weightGrams?: number;
  battery?: string;
  propulsion?: string;
  notes?: string;
};

export type FlightSubmissionData = {
  videoUrl: string;
  finalPhotoUrl: string;
  learned: string;
};

export const idvStatuses = ["verified", "over_18", "pending", "needs_submission", "rejected", "not_found"] as const;
export type IdvStatus = (typeof idvStatuses)[number];

/** Hands out profile numbers: 1, 2, 3 and so on. */
export const profileNumber = pgSequence("profile_number");

export const users = pgTable(
  "users",
  {
    id: id(),
    // What shows in the profile's URL.
    number: integer("number").notNull().unique().default(sql`nextval('profile_number')`),
    // Callers lowercase before insert/lookup; the check catches any that forget.
    email: text("email").notNull().unique(),
    // Legal name from Hack Club Auth. Only staff see it (to send grants).
    name: text("name").notNull(),
    // What the person goes by. Picked on every sign-in, unless they chose their
    // own; null on older rows until they sign in again. Show it with displayNameOf().
    displayName: text("display_name"),
    // True once they set a name on their profile, so Slack stops replacing it.
    nameIsCustom: boolean("name_is_custom").default(false).notNull(),
    // Shown on their profile.
    bio: text("bio"),
    slackId: text("slack_id"),
    hcaId: text("hca_id").unique(),
    idvStatus: text("idv_status", { enum: idvStatuses }),
    idvCheckedAt: timestamp("idv_checked_at", { withTimezone: true }),
    // Set once, at first sign-in: true if they weren't ID-verified with Hack Club
    // yet, so Throttle is likely their first program. Null for accounts made
    // before this was tracked, or when Hack Club didn't say.
    newToHackClub: boolean("new_to_hack_club"),
    avatarUrl: text("avatar_url"),
    role: userRole("role").default("maker").notNull(),
    fuel: integer("fuel").default(0).notNull(),
    // From their browser, like "Asia/Kolkata". Null until they've been back since we started asking.
    timeZone: text("time_zone"),
    // Whether the bot may DM them before their streak ends.
    streakDms: boolean("streak_dms").default(true).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check("users_idv_status", sql`${t.idvStatus} is null or ${t.idvStatus} in ('verified', 'over_18', 'pending', 'needs_submission', 'rejected', 'not_found')`),
  ],
);

export const dailyVisits = pgTable(
  "daily_visits",
  {
    day: date("day").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.userId] })],
);

export const sessions = pgTable(
  "sessions",
  {
    // sha256 hex of the cookie token, so a DB leak can't be replayed as a cookie.
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    // Whether this sign-in asked Hack Club for a birthday and address. See lib/hca-details.ts.
    askedForDetails: boolean("asked_for_details").default(false).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("sessions_user_idx").on(t.userId),
    index("sessions_expires_idx").on(t.expiresAt),
  ],
);

/** Hands out project ids: 1, 2, 3 and so on. */
export const projectNumber = pgSequence("project_number");

export const projects = pgTable(
  "projects",
  {
    // A plain number, stored as text. It's what shows in the URL.
    id: text("id").primaryKey().default(sql`nextval('project_number')::text`),
    // The long id from before projects were numbered, so old links still work.
    legacyId: text("legacy_id").unique(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    // Not used anymore. Kept so older projects don't lose what was picked.
    category: aircraftCategory("category"),
    tier: integer("tier").notNull(),
    // Optional while drafting; required before submitting for review.
    repoUrl: text("repo_url"),
    // Called "Description" on the site.
    pitch: text("pitch").notNull(),
    // Optional while drafting; required before Design Review.
    coverUrl: text("cover_url"),
    status: projectStatus("status").default("drafting").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdateFn(() => new Date()),
  },
  (t) => [
    index("projects_owner_idx").on(t.ownerId),
    check("projects_tier_range", sql`${t.tier} between 1 and 3`),
  ],
);

export const logEntries = pgTable(
  "log_entries",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    minutes: integer("minutes").notNull(),
    body: text("body").notNull(),
    photos: jsonb("photos").$type<string[]>().default([]).notNull(),
    phase: logPhase("phase").notNull(),
    // The day it counts for in a streak, on the maker's own clock. Set once, so
    // travelling can't change it. Null on entries from before streaks.
    day: date("day"),
    createdAt: createdAt(),
  },
  (t) => [
    index("log_entries_project_idx").on(t.projectId),
    index("log_entries_author_idx").on(t.authorId),
    index("log_entries_created_idx").on(t.createdAt),
  ],
);

/** A maker's parts list, private to them. Reviewers read the repo's bom.csv instead. */
export const projectBoms = pgTable("project_boms", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
  rows: jsonb("rows").$type<BomRow[]>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Likes on the Explore page. One per person per project. */
export const projectLikes = pgTable(
  "project_likes",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("project_likes_user_idx").on(t.userId),
  ],
);

/** Projects admins put at the top of Explore. Its own table so picking one doesn't bump the project's updatedAt. */
export const staffPicks = pgTable("staff_picks", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
  pickedById: text("picked_by_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

/** A maker's connection to Lapse. In its own table so the token never travels with a User. */
export const lapseAccounts = pgTable("lapse_accounts", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // Encrypted. See lib/lapse.ts.
  token: text("token").notNull(),
  connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Permission to read a maker's birthday and address from Hack Club Auth. We keep
 * the token, not the details, and look them up when they're needed. In its own
 * table so the token never travels with a User.
 */
export const hcaDetailsAccess = pgTable("hca_details_access", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // Encrypted. See lib/hca-details.ts.
  token: text("token").notNull(),
  sharedAt: timestamp("shared_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Lapses attached to journal entries. The entry's minutes already include them. */
export const logEntryLapses = pgTable(
  "log_entry_lapses",
  {
    // Lapse's own id. As the primary key, a Lapse can only ever count once.
    id: text("id").primaryKey(),
    entryId: text("entry_id")
      .notNull()
      .references(() => logEntries.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    seconds: integer("seconds").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("log_entry_lapses_entry").on(t.entryId)],
);

/** A maker's connection to Hackatime. In its own table so the token never travels with a User. */
export const hackatimeAccounts = pgTable("hackatime_accounts", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  hackatimeId: integer("hackatime_id").notNull(),
  // Encrypted. See lib/hackatime.ts.
  token: text("token").notNull(),
  connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Hackatime projects linked to an aircraft. All of their time counts. The time
 * up to `designUntil` is for the Design Review and the rest is for the Build
 * Review. As the primary key, a Hackatime project can only count for one aircraft.
 */
export const projectHackatime = pgTable(
  "project_hackatime",
  {
    hackatimeId: integer("hackatime_id").notNull(),
    name: text("name").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    designUntil: timestamp("design_until", { withTimezone: true }).notNull(),
    /** The numbers below cover everything up to here. */
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
    // Without synced Lapses. The AI ones are the part of it that was AI coding.
    designSeconds: integer("design_seconds").default(0).notNull(),
    designAiSeconds: integer("design_ai_seconds").default(0).notNull(),
    buildSeconds: integer("build_seconds").default(0).notNull(),
    buildAiSeconds: integer("build_ai_seconds").default(0).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.hackatimeId, t.name] }),
    index("project_hackatime_project").on(t.projectId),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
    kind: submissionKind("kind").notNull(),
    status: submissionStatus("status").default("pending").notNull(),
    data: jsonb("data")
      .$type<DesignSubmissionData | FlightSubmissionData>()
      .notNull(),
    claimedById: text("claimed_by_id").references(() => users.id),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("submissions_project_idx").on(t.projectId),
    index("submissions_queue_idx").on(t.status, t.kind, t.createdAt),
  ],
);

/** What GitHub said about the repo's commits when a review was approved. Dates are ISO strings. */
export type CommitEvidence = { url: string; count: number; first: string | null; last: string | null };

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    submissionId: text("submission_id")
      .notNull()
      .references(() => submissions.id),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onUpdate: "cascade" }),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => users.id),
    result: reviewResult("result").notNull(),
    hoursSubmitted: real("hours_submitted").notNull(),
    hoursOverride: real("hours_override"),
    // Frozen at review time so later tier edits don't rewrite history.
    tier: integer("tier").notNull(),
    tierOverride: integer("tier_override"),
    grantCents: integer("grant_cents").default(0).notNull(),
    // Design hours the grant didn't use. Set on the design review, then copied to
    // the build (flight) review that pays them out as fuel.
    unusedHours: real("unused_hours").default(0).notNull(),
    fuel: integer("fuel").default(0).notNull(),
    // Internal only, all three. What was built is asked for on approval, and the
    // reason only when the hours changed. Null on reviews from before that.
    justification: text("justification").notNull(),
    technicalFeatures: text("technical_features"),
    hoursChangeReason: text("hours_change_reason"),
    // Saved on approval so it can't change afterwards. Null means GitHub couldn't be reached.
    commits: jsonb("commits").$type<CommitEvidence>(),
    // No longer used.
    proof: jsonb("proof"),
    feedback: text("feedback"), // shown to the maker
    createdAt: createdAt(),
  },
  (t) => [
    index("reviews_project_idx").on(t.projectId),
    index("reviews_submission_idx").on(t.submissionId),
    index("reviews_created_idx").on(t.createdAt),
  ],
);

/**
 * Where an approved review stands with Airtable. No row means nobody has tried to send it.
 * See lib/airtable.ts.
 */
export const airtableRecords = pgTable("airtable_records", {
  reviewId: text("review_id")
    .primaryKey()
    .references(() => reviews.id, { onDelete: "cascade" }),
  // Airtable's id for the row. Null until it's there.
  recordId: text("record_id"),
  // Why the last try didn't work, for admins. Never holds personal details.
  problem: text("problem"),
  // Set while it's being sent, so two tries can't make two rows.
  startedAt: timestamp("started_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});

/** "ordered" is bought and on its way. Things with nothing to ship skip it. */
export const orderStatus = pgEnum("order_status", ["pending", "ordered", "fulfilled", "cancelled"]);

export const orderNumber = pgSequence("order_number");

/** Shop orders. What was bought is copied in, so later price changes don't touch it. */
export const shopOrders = pgTable(
  "shop_orders",
  {
    id: text("id").primaryKey().default(sql`nextval('order_number')::text`),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /** The item's id in src/lib/shop.ts, which may since have been taken off the shelf. */
    itemId: text("item_id").notNull(),
    itemName: text("item_name").notNull(),
    fuel: integer("fuel").notNull(),
    makerNote: text("maker_note"),
    /** Encrypted, see src/lib/address.ts. Null when nothing is shipped, or once cancelled. */
    address: text("address"),
    status: orderStatus("status").notNull().default("pending"),
    /** Tracking number or message. The maker sees it. */
    staffNote: text("staff_note"),
    handledById: text("handled_by_id").references(() => users.id),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    /** When we bought it. Null for grants and anything else that went straight to fulfilled. */
    orderedAt: timestamp("ordered_at", { withTimezone: true }),
    orderedById: text("ordered_by_id").references(() => users.id),
    /** Bought from a seller, or an HCB grant so they buy it themselves. */
    via: text("via", { enum: ["seller", "grant"] }),
    seller: text("seller"),
    /** Only for admins: it can show what's in the order. */
    sellerUrl: text("seller_url"),
    /** What it really cost us in US cents, with shipping. */
    costCents: integer("cost_cents"),
    /** The maker sees it. Always https. */
    trackingUrl: text("tracking_url"),
    /** Who opened a seller's page to buy it, so two admins don't both pay. */
    buyingById: text("buying_by_id").references(() => users.id),
    buyingAt: timestamp("buying_at", { withTimezone: true }),
    /** One per order form, so sending the same form twice makes one order. */
    requestKey: text("request_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("shop_orders_request_idx").on(t.userId, t.requestKey),
    index("shop_orders_status_idx").on(t.status, t.createdAt),
    check("shop_orders_fuel_positive", sql`${t.fuel} > 0`),
    check("shop_orders_cost_not_negative", sql`${t.costCents} >= 0`),
  ],
);

/**
 * What admins changed about the shop, and what each item costs us. A key is an
 * item's id, or "id:version". Text and fuel left null are as src/lib/shop.ts has
 * them, and "" means taken out. With a section, it's an item added on the site.
 */
export const shopItems = pgTable(
  "shop_items",
  {
    key: text("key").primaryKey(),
    section: text("section"),
    name: text("name"),
    blurb: text("blurb"),
    note: text("note"),
    ask: text("ask"),
    fuel: bigint("fuel", { mode: "number" }),
    /** An uploaded photo's address. */
    photo: text("photo"),
    /** Only for added items: nothing to ship. */
    digital: boolean("digital").notNull().default(false),
    hidden: boolean("hidden").notNull().default(false),
    // The rest is only for admins.
    costCents: bigint("cost_cents", { mode: "number" }),
    shippingCents: bigint("shipping_cents", { mode: "number" }),
    vendor: text("vendor"),
    vendorUrl: text("vendor_url"),
    staffNote: text("staff_note"),
    /** Goes up with every save, so two admins can't overwrite each other. */
    version: integer("version").notNull().default(1),
    updatedById: text("updated_by_id").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [
    check("shop_items_fuel_positive", sql`${t.fuel} > 0`),
    check("shop_items_costs_not_negative", sql`${t.costCents} >= 0 and ${t.shippingCents} >= 0`),
  ],
);

/**
 * Where the AI says an order can be bought. See lib/sourcing. It only ever holds
 * the item and the country, never who ordered it or their address.
 */
export const orderSourcing = pgTable(
  "order_sourcing",
  {
    orderId: text("order_id")
      .primaryKey()
      .references(() => shopOrders.id, { onDelete: "cascade" }),
    /** The item and version searched for, so the same search can be used again. */
    itemId: text("item_id").notNull(),
    /** ISO code, like "PK". */
    country: text("country").notNull(),
    status: text("status", { enum: ["searching", "done", "failed"] }).notNull(),
    options: jsonb("options").$type<SellerOption[]>().notNull().default([]),
    problem: text("problem").$type<SourcingProblem>(),
    /** A new one each search, so a slow old search can't overwrite a newer one. */
    runId: text("run_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("order_sourcing_reuse_idx").on(t.itemId, t.country, t.finishedAt)],
);

/** What admins wrote about a maker or an aircraft. Only admins see it. */
export const staffNotes = pgTable(
  "staff_notes",
  {
    id: id(),
    // Exactly one of these is set.
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("staff_notes_user_idx").on(t.userId),
    index("staff_notes_project_idx").on(t.projectId),
    check("staff_notes_one_target", sql`num_nonnulls(${t.userId}, ${t.projectId}) = 1`),
  ],
);

export const fuelBonusKinds = ["streak", "resolution"] as const;

/**
 * Extra fuel on top of an approved Build Review, one row per reason. It's already
 * added to users.fuel. reviews.fuel stays without it. See lib/streaks.ts.
 */
export const fuelBonuses = pgTable(
  "fuel_bonuses",
  {
    reviewId: text("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: fuelBonusKinds }).notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    percent: integer("percent").notNull(),
    fuel: integer("fuel").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.reviewId, t.kind] }),
    index("fuel_bonuses_user_idx").on(t.userId),
    check("fuel_bonuses_kind", sql`${t.kind} in ('streak', 'resolution')`),
    check("fuel_bonuses_positive", sql`${t.fuel} > 0`),
  ],
);

/** A promise to journal on a number of days by the end of February. One per person. */
export const resolutions = pgTable(
  "resolutions",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    goalDays: integer("goal_days").notNull(),
    // A few words of their own. Everyone can see it.
    note: text("note"),
    // Days before this one don't count.
    startsOn: date("starts_on").notNull(),
    keptAt: timestamp("kept_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [check("resolutions_goal", sql`${t.goalDays} between 1 and 366`)],
);

/** What the bot already said about streaks, so nothing goes out twice. */
export const streakNotices = pgTable("streak_notices", {
  key: text("key").primaryKey(),
  createdAt: createdAt(),
});

/** Fuel an admin gave or took by hand. The balance itself is users.fuel. */
export const fuelAdjustments = pgTable(
  "fuel_adjustments",
  {
    /** Made with the form, so sending the same form twice counts once. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    adminId: text("admin_id")
      .notNull()
      .references(() => users.id),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("fuel_adjustments_user_idx").on(t.userId),
    check("fuel_adjustments_not_zero", sql`${t.amount} <> 0`),
  ],
);

/** People who can't sign in. In its own table so the reason never travels with a User. */
export const userBans = pgTable("user_bans", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  bannedById: text("banned_by_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

/**
 * Projects only their maker and staff can see. The maker isn't told, so this
 * stays out of the Project type and everything handed to their pages.
 */
export const projectShadowBans = pgTable("project_shadow_bans", {
  projectId: text("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade", onUpdate: "cascade" }),
  reason: text("reason").notNull(),
  bannedById: text("banned_by_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
});

/** A row as it reads back out of jsonb, where dates are strings. */
type Stored<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

/** Everything a project had when it was deleted. Ids only for people: no emails, legal names or tokens. */
export type DeletedSnapshot = {
  project: Stored<typeof projects.$inferSelect>;
  /** Newest first, like the lists below. */
  entries: (Stored<typeof logEntries.$inferSelect> & {
    lapses: Stored<typeof logEntryLapses.$inferSelect>[];
  })[];
  hackatime: Stored<typeof projectHackatime.$inferSelect>[];
  submissions: Stored<typeof submissions.$inferSelect>[];
  reviews: Stored<typeof reviews.$inferSelect>[];
  notes: Stored<typeof staffNotes.$inferSelect>[];
  likes: number;
  staffPick: Stored<typeof staffPicks.$inferSelect> | null;
  shadowBan: Stored<typeof projectShadowBans.$inferSelect> | null;
  /** Missing on copies from before parts lists, and when there wasn't one. */
  bom?: Stored<typeof projectBoms.$inferSelect>;
};

/** Projects that were deleted, kept for admins. See lib/delete-project.ts. */
export const deletedProjects = pgTable("deleted_projects", {
  // No foreign key: the project is gone. Numbers are never handed out twice.
  projectId: text("project_id").primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  // Not used anymore, like the one on projects.
  category: text("category", { enum: aircraftCategory.enumValues }),
  tier: integer("tier").notNull(),
  status: text("status", { enum: projectStatus.enumValues }).notNull(),
  // Journal and Hackatime time together.
  minutes: integer("minutes").notNull(),
  // Null when the maker deleted their own draft.
  reason: text("reason"),
  deletedById: text("deleted_by_id")
    .notNull()
    .references(() => users.id),
  deletedAt: timestamp("deleted_at", { withTimezone: true }).defaultNow().notNull(),
  snapshot: jsonb("snapshot").$type<DeletedSnapshot>().notNull(),
});

export const helpTicketStatuses = ["open", "claimed", "resolved"] as const;

/**
 * One per question in the help channel. The question's text is never kept here,
 * since Hack Club's Slack rules treat that as scraping. See lib/help.
 */
export const helpTickets = pgTable(
  "help_tickets",
  {
    id: id(),
    channelId: text("channel_id").notNull(),
    questionTs: text("question_ts").notNull(),
    askerSlackId: text("asker_slack_id").notNull(),
    status: text("status", { enum: helpTicketStatuses }).default("open").notNull(),
    claimedBySlackId: text("claimed_by_slack_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    firstReplyAt: timestamp("first_reply_at", { withTimezone: true }),
    resolvedBySlackId: text("resolved_by_slack_id"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    // The bot's reply in the thread and its card in the team channel.
    replyTs: text("reply_ts"),
    cardTs: text("card_ts"),
    // From src/lib/help-answers.ts, when the AI picked one.
    answerId: text("answer_id"),
    answerWrong: boolean("answer_wrong").default(false).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("help_tickets_question_idx").on(t.channelId, t.questionTs),
    index("help_tickets_status_idx").on(t.status),
    check("help_tickets_status", sql`${t.status} in ('open', 'claimed', 'resolved')`),
  ],
);

/** The days the unanswered reminder has run, so it goes out once a day across restarts and servers. */
export const helpReminders = pgTable("help_reminders", {
  day: date("day").primaryKey(),
  createdAt: createdAt(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: text("actor_id").references(() => users.id),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_target_idx").on(t.targetType, t.targetId),
    index("audit_log_project_idx").on(sql`(${t.meta}->>'projectId')`),
    index("audit_log_actor_idx").on(t.actorId),
    index("audit_log_created_idx").on(t.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type LogEntry = typeof logEntries.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type ShopOrder = typeof shopOrders.$inferSelect;
