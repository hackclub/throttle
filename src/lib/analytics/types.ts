import type { Project, Review, Submission, User } from "@/lib/db/schema";
import type { Tier } from "@/lib/tiers";

// What the analytics pages work from. Times are milliseconds, so the maths stays
// plain numbers and can be tested without a database.

export type Maker = Pick<User, "id" | "number" | "avatarUrl" | "role" | "timeZone"> & {
  /** Display name, never the legal one. */
  name: string;
  /** Null when it wasn't recorded. */
  isNew: boolean | null;
  banned: boolean;
};

export type ProjectRow = Pick<Project, "id" | "title" | "status" | "ownerId" | "repoUrl"> & {
  tier: Tier;
  createdAt: number;
  hasCover: boolean;
  shadowBanned: boolean;
  /** Minutes from linked Hackatime projects. */
  hackatimeDesign: number;
  hackatimeBuild: number;
};

export type Entry = {
  id: string;
  projectId: string;
  authorId: string;
  minutes: number;
  phase: "design" | "build";
  createdAt: number;
  /** The day it counts for in a streak, "YYYY-MM-DD". */
  day: string;
  words: number;
  photos: number;
  lapses: number;
};

export type SubmissionRow = Pick<Submission, "id" | "projectId" | "kind" | "status"> & { createdAt: number };

export type ReviewRow = Pick<
  Review,
  "id" | "submissionId" | "projectId" | "reviewerId" | "result" | "grantCents" | "feedback" | "hoursChangeReason"
> & {
  kind: Submission["kind"];
  /** Hours the maker sent in. */
  claimed: number;
  /** Hours the reviewer accepted. 0 unless it was approved. */
  approved: number;
  /** With streak and resolution bonuses. */
  fuel: number;
  submittedAt: number;
  createdAt: number;
};

/** Things that only the audit log knows about. */
export type LoggedEvent = {
  id: string;
  kind: "tier" | "grant_sent";
  projectId: string;
  createdAt: number;
  from: number | null;
  to: number | null;
};

export type ResolutionRow = { userId: string; goalDays: number; startsOn: string; kept: boolean };

export type Dataset = {
  now: number;
  makers: Maker[];
  projects: ProjectRow[];
  entries: Entry[];
  submissions: SubmissionRow[];
  /** Oldest first. */
  reviews: ReviewRow[];
  events: LoggedEvent[];
  resolutions: ResolutionRow[];
};
